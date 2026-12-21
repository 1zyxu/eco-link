const {
  app,
  BrowserWindow,
  ipcMain,
  session,
  desktopCapturer,
  systemPreferences,
  screen,
} = require('electron')
const { WebSocketServer, WebSocket } = require('ws')
const crypto = require('crypto'),
  os = require('os'),
  path = require('path')
const mac = process.platform === 'darwin',
  port = mac ? 47839 : 47838
let w,
  server,
  peer,
  keys,
  discovery,
  approved = false,
  accept
const emit = (...a) => {
  if (w && !w.isDestroyed()) w.webContents.send('event', ...a)
}
function resetKeys() {
  clearTimeout(inputDeadline)
  if (keys) {
    keys.stdin.end()
    keys = null
  }
  emit('access', false)
}
let pending
function clearPending() {
  clearTimeout(pending?.timer)
  clearInterval(pending?.repeat)
  pending = null
}
let wResetPicker
function reset(reason) {
  wResetPicker?.()
  clearPending()
  resetKeys()
  const old = peer
  peer = null
  old?.terminate()
  approved = false
  accept = null
  emit('closed', reason)
}
function dial(device, token = '') {
  const suffix = token ? '?return=' + token : ''
  return new WebSocket(
    'ws://' +
      device.ip +
      ':' +
      (mac ? 47838 : 47839) +
      '/' +
      encodeURIComponent(discovery.id) +
      suffix,
    { maxPayload: 131072, handshakeTimeout: 2200 },
  )
}
function reverse(device, mode) {
  const token = crypto.randomBytes(16).toString('hex')
  emit('notice', 'Retrying from the other device…')
  const retry = () => discovery.requestReturn(device, token)
  pending = {
    device,
    mode,
    token,
    repeat: setInterval(retry, 1000),
    timer: setTimeout(
      () =>
        reset(
          'Neither direction connected. Allow Eco Link on both private network firewalls.',
        ),
      6500,
    ),
  }
  retry()
}
function attach(s, code, device, outgoing, mode, fallback = false) {
  peer = s
  const nonce = crypto.randomBytes(24).toString('hex')
  let key,
    out = 0,
    inc = 0
  const timer = setTimeout(() => {
    if (peer === s) reset('Pairing timed out')
  }, 45000)
  function failed() {
    if (peer !== s) return
    if (fallback && inc === 0 && device.reverse) {
      peer = null
      s.terminate()
      reverse(device, mode)
    } else
      reset('Connection failed. Check private network access on both devices.')
  }
  s.on('error', failed)
  s.on('close', () => {
    clearTimeout(timer)
    if (peer === s) {
      if (inc === 0) failed()
      else reset('Disconnected')
    }
  })
  const start = () => s.send(nonce)
  if (s.readyState === WebSocket.OPEN) start()
  else s.on('open', start)
  s.sendPacket = (obj) => {
    const c = crypto.createCipheriv('aes-256-gcm', key, iv(mac, out++))
    s.send(
      Buffer.concat([c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]),
    )
  }
  function iv(side, i) {
    const b = Buffer.alloc(12)
    b[0] = Number(side)
    b.writeUInt32BE(i, 8)
    return b
  }
  s.on('message', (data) => {
    if (peer !== s) return
    try {
      if (!key) {
        if (!/^[a-f0-9]{48}$/.test(data.toString())) throw Error()
        key = crypto.hkdfSync(
          'sha256',
          Buffer.from(code),
          Buffer.from(mac ? nonce + data : data + nonce),
          'Eco Link v1',
          32,
        )
        s.sendPacket('hello')
        return
      }
      const d = crypto.createDecipheriv('aes-256-gcm', key, iv(!mac, inc++))
      d.setAuthTag(data.subarray(-16))
      const msg = JSON.parse(
        Buffer.concat([d.update(data.subarray(0, -16)), d.final()]).toString(),
      )
      if (inc === 1) {
        if (msg !== 'hello') throw Error()
        if (outgoing) s.sendPacket({ request: mode })
        return
      }
      if (!approved) {
        if (inc !== 2) throw Error()
        if (outgoing) {
          if (msg.accept !== true) return reset('Request declined')
          clearTimeout(timer)
          approved = true
          emit('paired', mode)
        } else {
          if (!['audio', 'both', 'video', 'none'].includes(msg.request))
            throw Error()
          accept = () => {
            if (peer !== s) return
            clearTimeout(timer)
            approved = true
            accept = null
            s.sendPacket({ accept: true })
            emit('paired', 'none')
          }
          emit('request', {
            name: device.name,
            ip: device.ip,
            mode: msg.request,
          })
          if (!w.isFocused()) w.flashFrame(true)
        }
        return
      }
      emit('signal', msg)
    } catch {
      reset('Connection failed. Try again.')
    }
  })
}
function decodeURIComponentSafe(value) {
  try {
    return decodeURIComponent(value)
  } catch {
    return ''
  }
}
function browse() {
  discovery = require('./discovery.cjs')(
    mac,
    emit,
    () => !peer && !pending,
    (device, token) => {
      if (peer || pending) return
      attach(dial(device, token), discovery.secret(device), device, false)
    },
  )
  server = new WebSocketServer({
    port,
    host: '0.0.0.0',
    maxPayload: 131072,
    verifyClient: (info) => !info.origin,
  })
  server.on('error', () =>
    emit('notice', 'Port busy. Close any other copy of Eco Link.'),
  )
  server.on('connection', (s, r) => {
    s.on('error', () => {})
    const [raw, token] = r.url.slice(1).split('?return=')
    const id = decodeURIComponentSafe(raw)
    const device = token ? pending?.device : discovery.devices.get(id)
    if (
      (pending || token) &&
      (!pending || pending.token !== token || pending.device.id !== id)
    )
      return s.terminate()
    if (peer || !device || r.socket.remoteAddress !== device.ip)
      return s.terminate()
    try {
      const mode = pending?.mode
      clearPending()
      attach(s, discovery.secret(device), device, !!token, mode)
    } catch {
      s.terminate()
    }
  })
}
ipcMain.on('start', (_, id, mode) => {
  const device = discovery.devices.get(id)
  if (peer || pending) return
  if (!device) return reset('Device went offline')
  try {
    const key = discovery.secret(device)
    attach(dial(device), key, device, true, mode, true)
  } catch {
    reset('Device unavailable')
  }
})
ipcMain.on('accept', () => accept?.())
ipcMain.on('decline', () => {
  if (accept) {
    peer.sendPacket({ accept: false })
    reset('')
  }
})
ipcMain.on('signal', (_, m) => {
  if (approved) peer?.sendPacket(m)
})
ipcMain.on('exit', () => reset(''))
ipcMain.on('full', () => w.setFullScreen(!w.isFullScreen()))
ipcMain.on('access', (_, on) => {
  resetKeys()
  if (!mac || !approved || !on) return
  if (!systemPreferences.isTrustedAccessibilityClient(true)) {
    emit('notice', 'Allow Eco Link in Accessibility, then try again.')
    return
  }
  const p = (keys = require('child_process').spawn(
    path.join(process.resourcesPath, 'EcoKeys'),
    [],
    { stdio: ['pipe', 'pipe', 'ignore'] },
  ))
  p.stdin.on('error', () => {})
  p.stdout.on('data', () => {
    if (keys === p) emit('access', true)
  })
  const done = () => {
    if (keys === p) {
      resetKeys()
      emit('notice', 'Check Accessibility permission for Eco Link and EcoKeys.')
    }
  }
  p.on('error', done)
  p.on('exit', done)
})
let inputDeadline
ipcMain.on('pointer', (_, op, x, y) => {
  if (!keys) return
  if (op === 'alive') {
    clearTimeout(inputDeadline)
    inputDeadline = setTimeout(() => {
      if (keys) resetKeys()
    }, 4000)
    return
  }
  if (
    !['move', 'button', 'scroll', 'reset'].includes(op) ||
    ![x, y].every((v) => Number.isInteger(v) && Math.abs(v) <= 8192)
  )
    return
  if (op === 'reset') clearTimeout(inputDeadline)
  keys.stdin.write(op + ' ' + x + ' ' + y + '\n')
})
ipcMain.on('key', (_, k, down) => {
  if (keys && Number.isInteger(k) && k >= 0 && k <= 126)
    keys.stdin.write(k + ' ' + Number(!!down) + '\n')
})
app.whenReady().then(() => {
  const standardCapture = require('./capture.cjs')({
    getSources: (options) => desktopCapturer.getSources(options),
    primary: () => screen.getPrimaryDisplay().id,
    authorized: (frame) =>
      approved &&
      !!frame &&
      !w.isDestroyed() &&
      frame === w.webContents.mainFrame,
    report: (reason) => emit('captureFailure', reason),
    screenStatus: () =>
      mac ? systemPreferences.getMediaAccessStatus('screen') : 'unknown',
  })
  const setPicker = (native) =>
    session.defaultSession.setDisplayMediaRequestHandler(
      native
        ? (_r, reply) => {
            emit('captureFailure', 'picker')
            try {
              reply({})
            } catch {}
          }
        : standardCapture,
      { useSystemPicker: native },
    )
  setPicker(false)
  ipcMain.handle('picker', (event, on) => {
    if (
      !mac ||
      event.senderFrame !== w.webContents.mainFrame ||
      (on && !approved)
    )
      return false
    setPicker(on === true)
    return true
  })
  wResetPicker = () => setPicker(false)
  ipcMain.on('screenSettings', (event) => {
    if (mac && event.sender === w.webContents)
      require('electron')
        .shell.openExternal(
          'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
        )
        .catch(() =>
          emit(
            'notice',
            'Open Privacy & Security → Screen & System Audio Recording.',
          ),
        )
  })
  w = new BrowserWindow({
    width: 1010,
    height: 710,
    minWidth: 760,
    minHeight: 570,
    backgroundColor: '#101720',
    titleBarStyle: mac ? 'hiddenInset' : 'default',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  })
  w.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (!approved || url !== 'about:blank' || frameName !== 'ecoOutput')
      return { action: 'deny' }
    return {
      action: 'allow',
      overrideBrowserWindowOptions: {
        title: 'Eco Link OBS',
        frame: false,
        hasShadow: false,
        autoHideMenuBar: true,
        backgroundColor: '#000000',
        webPreferences: {
          backgroundThrottling: false,
          nodeIntegration: false,
          contextIsolation: true,
        },
      },
    }
  })
  w.webContents.on('did-create-window', (child) => {
    child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    child.webContents.on('will-navigate', (e) => e.preventDefault())
    child.setMenu(null)
    child.setAspectRatio(child.getSize()[0] / child.getSize()[1])
  })
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  w.webContents.on('render-process-gone', () => reset(''))
  w.webContents.once('did-finish-load', browse)
  if (app.isPackaged)
    require('./updates.cjs').setup(app, w, emit, () => !!peer || !!pending)
  w.loadFile(path.join(__dirname, 'index.html'))
})
app.on('window-all-closed', () => {
  reset('')
  app.quit()
})
