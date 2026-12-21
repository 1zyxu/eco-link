const $ = (id) => document.getElementById(id),
  mac = eco.mac,
  here = mac ? 'Mac' : 'PC',
  there = mac ? 'PC' : 'Mac',
  video = document.querySelector('video')
let pc,
  channel,
  local,
  remote,
  access = false,
  typing = false,
  timer,
  sessionID = 0
const held = new Set()
function notice(t) {
  clearTimeout(timer)
  $('notice').textContent = t
  $('notice').hidden = !t
  timer = setTimeout(() => ($('notice').hidden = true), 6500)
}
function send(m) {
  if (channel?.readyState === 'open') channel.send(JSON.stringify(m))
}
let initial = 'none'
const labels = {
  both: 'screen and audio',
  video: 'screen',
  audio: 'audio',
  none: 'connection',
}
function home() {
  initial = 'none'
  $('home').hidden = false
  $('desk').hidden = true
  $('invite').hidden = true
  $('browse').hidden = false
  $('end').hidden = true
  $('status').textContent = 'Discoverable'
}
if (mac) document.body.classList.add('mac')
$('machine').textContent = here
home()
function invite(device, incoming) {
  $('browse').hidden = true
  $('invite').hidden = false
  $('status').textContent = incoming ? 'Request' : 'Waiting…'
  $('direction').textContent = incoming
    ? 'INCOMING REQUEST'
    : 'WAITING FOR ACCEPTANCE'
  $('person').textContent = device.name
  $('description').textContent =
    there +
    ' · ' +
    device.ip +
    ' — ' +
    (device.mode === 'none'
      ? 'Connect without sharing.'
      : incoming
        ? 'Accept to receive their ' + labels[device.mode] + '.'
        : 'Your ' + labels[device.mode] + ' will be shared once they accept.')
  $('actions').hidden = !incoming
  $('cancel').hidden = incoming
}
function devices(list) {
  const panel = $('devices')
  if (panel.dataset.rows === JSON.stringify(list)) return
  panel.dataset.rows = JSON.stringify(list)
  panel.replaceChildren()
  $('searching').hidden = !!list.length
  for (const d of list) {
    const row = document.createElement('div'),
      title = document.createElement('strong'),
      sub = document.createElement('small'),
      button = document.createElement('button')
    title.textContent = d.name
    sub.textContent = there + ' · ' + d.ip
    title.append(sub)
    button.className = 'primary'
    button.textContent = $('intent').value === 'none' ? 'Connect' : 'Share'
    button.onclick = () => {
      const mode = $('intent').value
      invite({ ...d, mode }, false)
      eco.send('start', d.id, mode)
    }
    row.append(title, button)
    panel.append(row)
  }
}
$('intent').onchange = () => {
  for (const b of $('devices').querySelectorAll('button'))
    b.textContent = $('intent').value === 'none' ? 'Connect' : 'Share'
}
$('accept').onclick = () => eco.send('accept')
$('decline').onclick = () => eco.send('decline')
$('cancel').onclick = () => eco.send('exit')
$('end').onclick = () => eco.send('exit')
function zoom() {
  document.body.classList.toggle('zoom')
  eco.send('full')
  $('full').textContent = document.body.classList.contains('zoom')
    ? 'Exit full screen'
    : 'Full screen'
}
$('full').onclick = zoom
$('mute').onclick = () => {
  video.muted = !video.muted
  $('mute').textContent = video.muted ? 'Unmute' : 'Mute'
}
function update(mode = '', incoming = false) {
  $('route').textContent = mode
    ? incoming
      ? there + ' → ' + here
      : here + ' → ' + there
    : 'Connected'
  video.hidden = !(incoming && mode && mode !== 'audio')
  $('empty').hidden = !video.hidden
  $('title').textContent = !mode
    ? 'Ready to share'
    : incoming
      ? 'Listening to ' + there
      : 'Sharing from this ' + here
  $('desc').textContent = !mode
    ? 'Choose Share on the device you want to stream from.'
    : {
        both: 'Screen and system audio',
        audio: 'System audio only',
        video: 'Screen only',
      }[mode]
  $('stop').hidden = !mode
  $('share').textContent = incoming
    ? 'Switch to ' + here
    : mode
      ? 'Update stream'
      : 'Share this device'
  $('mute').hidden = !incoming || mode === 'video'
  $('full').hidden = video.hidden
  $('stats').textContent = ''
  if (video.hidden && document.body.classList.contains('zoom')) zoom()
}
function bind(c) {
  channel = c
  c.onopen = () => {
    $('home').hidden = true
    $('desk').hidden = false
    $('status').textContent = 'Paired'
    $('end').hidden = false
    update()
    keysUI()
    if (initial !== 'none') {
      $('mode').value = initial
      $('mode').onchange()
      $('share').click()
      initial = 'none'
    }
  }
  c.onclose = () => {
    if (channel === c) eco.send('exit')
  }
  c.onmessage = (e) => {
    if (c !== channel) return
    const m = JSON.parse(e.data)
    if (m.mode && ['audio', 'video', 'both'].includes(m.mode)) {
      releaseStream()
      video.srcObject = remote
      video.play().catch(() => {})
      update(m.mode, true)
    } else if (m.stop) {
      releaseStream()
      update()
    } else if (!mac && typeof m.access === 'boolean') {
      access = m.access
      release()
      keysUI()
    } else if (mac && access && m.pointer)
      eco.send('pointer', m.pointer, m.x, m.y)
    else if (mac && access && Number.isInteger(m.key))
      eco.send('key', m.key, m.down)
  }
}
async function describe(p, d) {
  await p.setLocalDescription(d)
  if (p.iceGatheringState !== 'complete')
    await new Promise((resolve) => {
      p.onicegatheringstatechange = () => {
        if (p.iceGatheringState === 'complete') resolve()
      }
      setTimeout(resolve, 3500)
    })
  if (p === pc) eco.send('signal', p.localDescription.toJSON())
}
async function connect() {
  const p = (pc = new RTCPeerConnection({ iceServers: [] }))
  remote = new MediaStream()
  p.ontrack = (e) => {
    remote.addTrack(e.track)
    if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = 0
  }
  p.onconnectionstatechange = () => {
    if (pc === p && p.connectionState === 'failed') {
      eco.send('exit')
      notice('Media connection failed. Check LAN and firewall settings.')
    }
  }
  if (mac) {
    for (const kind of ['video', 'audio'])
      p.addTransceiver(kind, { direction: 'sendrecv' })
    bind(p.createDataChannel('controls'))
    await describe(p, await p.createOffer())
  } else p.ondatachannel = (e) => bind(e.channel)
}
eco.listen(async (type, m) => {
  try {
    if (type === 'update') {
      $('updates').textContent = m
      $('updates').classList.toggle('active', m.startsWith('Install'))
    }
    if (type === 'devices') devices(m)
    if (type === 'request') invite(m, true)
    if (type === 'paired') {
      initial = m
      $('status').textContent = 'Connecting…'
      await connect()
    }
    if (type === 'signal') {
      const p = pc
      await p.setRemoteDescription(m)
      if (!mac) {
        for (const t of p.getTransceivers()) t.direction = 'sendrecv'
        await describe(p, await p.createAnswer())
      }
    }
    if (type === 'notice') notice(m)
    if (type === 'access' && mac) {
      access = m
      send({ access })
      keysUI()
    }
    if (type === 'closed') {
      release()
      access = false
      releaseStream()
      channel = null
      pc?.close()
      pc = null
      video.srcObject = null
      update()
      home()
      if (m) notice(m)
    }
  } catch (e) {
    notice(e.message)
    eco.send('exit')
  }
})
function releaseStream() {
  sessionID++
  local?.getTracks().forEach((t) => t.stop())
  local = null
  for (const t of pc?.getTransceivers() || [])
    if (t.sender.track) t.sender.replaceTrack(null).catch(() => {})
  video.srcObject = null
}
$('stop').onclick = () => {
  releaseStream()
  send({ stop: true })
  update()
}
$('mode').onchange = () => ($('fps').disabled = $('mode').value === 'audio')
$('share').onclick = async () => {
  const mode = $('mode').value,
    fps = parseInt($('fps').value),
    id = ++sessionID
  let stream
  $('share').disabled = true
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: fps }, width: { ideal: 2560 } },
      audio: mode !== 'video' && {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      systemAudio: 'include',
    })
    if (id !== sessionID) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    if (mode === 'audio')
      for (const t of stream.getVideoTracks()) {
        t.stop()
        stream.removeTrack(t)
      }
    if (mode !== 'video' && !stream.getAudioTracks().length)
      throw Error(
        'System sound unavailable. Check audio capture permission or select Screen only.',
      )
    releaseStream()
    local = stream
    for (const track of stream.getTracks()) {
      const sender = pc
        .getTransceivers()
        .find((t) => t.receiver.track.kind === track.kind).sender
      track.onended = () => {
        if (local === stream) $('stop').click()
      }
      if (track.kind === 'video') {
        track.contentHint = 'motion'
        await track
          .applyConstraints({
            frameRate: { ideal: fps, max: fps },
            width: { max: 2560 },
          })
          .catch(() => {})
      }
      if (local !== stream) return
      await sender.replaceTrack(track)
      if (track.kind === 'video') {
        const params = sender.getParameters()
        if (params.encodings.length) {
          params.encodings[0].maxBitrate = 35000000
          params.encodings[0].maxFramerate = fps
          await sender.setParameters(params).catch(() => {})
        }
      }
    }
    if (local === stream) {
      send({ mode })
      update(mode)
    }
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop())
    if (local === stream && stream) $('stop').click()
    notice(
      e.name === 'NotAllowedError'
        ? 'Allow screen and system audio recording, then reopen Eco Link.'
        : e.message,
    )
  } finally {
    $('share').disabled = false
  }
}
setInterval(async () => {
  const p = pc
  if (!p || video.hidden) return
  for (const r of (await p.getStats()).values())
    if (
      p === pc &&
      r.type === 'inbound-rtp' &&
      r.kind === 'video' &&
      r.frameWidth
    )
      $('stats').textContent =
        r.frameWidth +
        ' × ' +
        r.frameHeight +
        ' · ' +
        (r.framesPerSecond || 0) +
        ' fps'
}, 1000)
const map = {
  Enter: 36,
  Tab: 48,
  Space: 49,
  Backspace: 51,
  Escape: 53,
  ControlLeft: 55,
  ControlRight: 59,
  ShiftLeft: 56,
  ShiftRight: 56,
  AltLeft: 58,
  AltRight: 58,
  ArrowLeft: 123,
  ArrowRight: 124,
  ArrowDown: 125,
  ArrowUp: 126,
  Home: 115,
  End: 119,
  PageUp: 116,
  PageDown: 121,
  Delete: 117,
  Minus: 27,
  Equal: 24,
  BracketLeft: 33,
  BracketRight: 30,
  Backslash: 42,
  Semicolon: 41,
  Quote: 39,
  Comma: 43,
  Period: 47,
  Slash: 44,
  Backquote: 50,
}
;[...'ASDFHGZXCVBQWERTYUIOPLKJNM'].forEach(
  (l, i) =>
    (map['Key' + l] = [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 17, 16, 32, 34, 31, 35,
      37, 40, 38, 45, 46,
    ][i]),
)
;[29, 18, 19, 20, 21, 23, 22, 26, 28, 25].forEach(
  (n, i) => (map['Digit' + i] = n),
)
$('updates').onclick = () => eco.send('updates')
function keysUI() {
  $('keyboard').textContent = mac
    ? access
      ? 'Revoke control'
      : 'Allow mouse & keyboard'
    : typing
      ? 'Controlling Mac'
      : 'Control Mac'
  $('keyboard').disabled = !mac && !access
  $('keyboard').classList.toggle('active', mac ? access : typing)
  $('shortcut').textContent = mac
    ? access
      ? 'PC input allowed'
      : ''
    : typing
      ? 'Esc → Windows'
      : access
        ? 'Mouse speed'
        : 'Enable on Mac first'
  $('speed').hidden = mac || !access || typing
  $('badge').hidden = !typing
  document.body.classList.toggle('control', typing)
}
let dx = 0,
  dy = 0
const pointer = (op, x = 0, y = 0) => send({ pointer: op, x, y })
function release() {
  if (typing) {
    for (const key of held) send({ key, down: false })
    pointer('reset')
  }
  dx = dy = 0
  held.clear()
  typing = false
  if (document.pointerLockElement) document.exitPointerLock()
  keysUI()
}
$('keyboard').onclick = async () => {
  if (mac) return eco.send('access', !access)
  if (typing) return release()
  if (!access) return
  try {
    await $('stage').requestPointerLock()
  } catch {
    notice('Click Control Mac again to capture the mouse.')
  }
}
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== $('stage') || !access || mac)
    return release()
  typing = true
  pointer('reset')
  pointer('alive')
  keysUI()
})
setInterval(() => {
  if (typing) pointer('alive')
}, 1000)
window.addEventListener('mousemove', (e) => {
  if (!typing) return
  dx += e.movementX * Number($('speed').value)
  dy += e.movementY * Number($('speed').value)
  const x = Math.trunc(dx),
    y = Math.trunc(dy)
  if (x || y) {
    pointer('move', x, y)
    dx -= x
    dy -= y
  }
})
for (const type of ['mousedown', 'mouseup'])
  window.addEventListener(
    type,
    (e) => {
      if (!typing) return
      e.preventDefault()
      if (e.button <= 2)
        pointer('button', e.button, type === 'mousedown' ? 1 : 0)
    },
    true,
  )
window.addEventListener('contextmenu', (e) => {
  if (typing) e.preventDefault()
})
window.addEventListener(
  'wheel',
  (e) => {
    if (!typing) return
    e.preventDefault()
    const scale = e.deltaMode === 0 ? 1 : 32
    pointer(
      'scroll',
      Math.round(e.deltaX * scale),
      Math.round(e.deltaY * scale),
    )
  },
  { passive: false },
)
window.addEventListener('blur', release)
for (const name of ['keydown', 'keyup'])
  window.addEventListener(
    name,
    (e) => {
      if (e.code === 'Escape' && name === 'keydown') {
        if (typing) release()
        else if (document.body.classList.contains('zoom')) zoom()
        return
      }
      if (!typing || mac) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const key = map[e.code],
        down = name === 'keydown'
      if (key === undefined) return
      if (down) held.add(key)
      else held.delete(key)
      send({ key, down })
    },
    true,
  )
