const fs = require('fs'),
  cp = require('child_process'),
  path = require('path')
const dir = path.resolve('.test'),
  exe = dir + '/Electron.app/Contents/MacOS/Electron'
for (const role of ['mac', 'pc']) {
  const folder = dir + '/' + role
  fs.cpSync('app', folder, { recursive: true })
  for (const f of ['main.cjs', 'preload.cjs']) {
    const file = folder + '/' + f
    fs.writeFileSync(
      file,
      fs
        .readFileSync(file, 'utf8')
        .replaceAll('4783', '4983')
        .replace(
          'mac ? 49838 : 49839',
          role === 'mac' ? 'mac ? 49999 : 49839' : 'mac ? 49838 : 49839',
        )
        .replaceAll("host: '0.0.0.0'", "host: '127.0.0.1'")
        .replace("process.platform === 'darwin'", String(role === 'mac')),
    )
  }
  const discovery = folder + '/discovery.cjs'
  fs.writeFileSync(
    discovery,
    fs
      .readFileSync(discovery, 'utf8')
      .replaceAll('4784', '4984')
      .replace('of targets', 'of ["127.0.0.1"]')
      .replace("port, '0.0.0.0'", "port, '127.0.0.1'"),
  )
  fs.appendFileSync(
    folder + '/main.cjs',
    `
ipcMain.on('pointer',(_,op,x,y)=>console.log('MOUSE',op,x,y));ipcMain.removeAllListeners('access');ipcMain.on('access',(_,v)=>emit('access',v));ipcMain.on('key',(_,k,d)=>console.log('TEST KEY',k,d))
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required')
app.on('browser-window-created',(_,win)=>{
 if(win!==w && w)return
 win.webContents.on('did-create-window',child=>{
 if(child.isMenuBarVisible()&&process.platform==='win32')throw Error('Unexpected menu')
 console.log('OBS window created')
})
win.webContents.on('console-message',(e)=>console.log(e.message))
 win.webContents.once('did-finish-load',async()=>{
 try{
 const result=await win.webContents.executeJavaScript('('+ ${test.toString()}.toString()+')('+'null'+')')
 console.log(result)
 }catch(e){console.error(e);app.exit(1)}
 })
})
`,
  )
}
let output = ''
function run(role) {
  const p = cp.spawn(exe, [
    '--user-data-dir=' + dir + '/' + role + 'data',
    dir + '/' + role + '/main.cjs',
  ])
  p.stderr.pipe(process.stderr)
  p.stdout.on('data', (s) => {
    output += s
    console.log(role, s.toString())
  })
  const timeout = setTimeout(() => p.kill(), 50000)
  p.on('exit', (c) => {
    clearTimeout(timeout)
    if (c !== 0) process.exitCode = 1
  })
}
process.on('beforeExit', () => {
  for (const item of [
    'MOUSE move 12 -8',
    'MOUSE button 2 1',
    'MOUSE scroll 0 80',
    'TEST KEY 0 true',
    'TEST KEY 0 false',
    'MOUSE reset',
    'OBS window created',
    'Clean output verified',
    'Remote quality passed',
    'Windows feed verified',
    'Capture fallback passed',
  ]) {
    if (!output.includes(item)) {
      console.error('Missing', item)
      process.exitCode = 1
    }
  }
  if (output.split('PASS').length !== 3) process.exitCode = 1
})
run('mac')
run('pc')
async function test() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const until = async (f) => {
    for (let i = 0; i < 120; i++) {
      if (f()) return
      await wait(100)
    }
    throw Error('Timeout ' + f + ' ' + document.body.innerText)
  }
  navigator.mediaDevices.getDisplayMedia = async (opt) => {
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d')
    setInterval(() => {
      ctx.fillStyle = Math.random() > 0.5 ? 'red' : 'blue'
      ctx.fillRect(0, 0, 300, 150)
    }, 40)
    const s = canvas.captureStream(25)
    if (opt.audio) {
      const ac = new AudioContext(),
        o = ac.createOscillator(),
        d = ac.createMediaStreamDestination()
      o.connect(d)
      o.start()
      s.addTrack(d.stream.getAudioTracks()[0])
    }
    return s
  }
  video.muted = true
  await until(() => document.querySelector('#devices button'))
  await wait(1800)
  if (mac) {
    await until(() => !$('actions').hidden && !$('invite').hidden)
    $('decline').click()
    await until(() => !$('browse').hidden)
    await wait(500)
    document.querySelector('#devices button').click()
  } else {
    document.querySelector('#devices button').click()
    await until(() => !$('browse').hidden)
    await until(() => !$('actions').hidden && !$('invite').hidden)
    $('accept').click()
  }
  await until(() => !$('desk').hidden)
  await until(() => $('route').textContent === 'Mac → PC')
  console.log('Automatic sharing passed')
  if (mac) $('keyboard').click()
  await until(() => access)
  if (!mac) {
    let lock = null
    Object.defineProperty(document, 'pointerLockElement', { get: () => lock })
    $('stage').requestPointerLock = () => {
      lock = $('stage')
      document.dispatchEvent(new Event('pointerlockchange'))
    }
    document.exitPointerLock = () => {
      lock = null
      document.dispatchEvent(new Event('pointerlockchange'))
    }
    $('keyboard').click()
    window.dispatchEvent(
      new MouseEvent('mousemove', { movementX: 12, movementY: -8 }),
    )
    window.dispatchEvent(new MouseEvent('mousedown', { button: 2 }))
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 80 }))
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }))
    if (typing || held.size || lock) throw Error('escape')
    $('keyboard').click()
    window.dispatchEvent(new Event('blur'))
    if (typing || held.size) throw Error('release')
  }
  if (!mac) {
    await until(() => video.videoWidth > 0)
    $('obs').click()
    await until(() => output?.document.querySelector('video')?.videoWidth > 0)
    if (
      output.document.body.children.length !== 1 ||
      !output.document.querySelector('video').muted
    )
      throw Error('OBS controls leaked')
    console.log('Clean output verified')
    $('obs').click()
    $('quality').value = '720'
    $('quality').onchange()
    await until(() => !$('switchBox').hidden)
    $('yes').click()
  } else {
    await until(() => $('quality').value === '720')
    console.log('Remote quality passed')
    $('ask').click()
  }
  await until(() => $('route').textContent === 'PC → Mac')
  if (mac) {
    await until(() => video.videoWidth > 0)
    $('obs').click()
    await until(() => output?.document.querySelector('video')?.videoWidth > 0)
    const clean = output.document.querySelector('video')
    if (
      output.document.title !== 'Eco Link OBS' ||
      clean.srcObject.getAudioTracks().length ||
      clean.srcObject.getVideoTracks()[0] !== remote.getVideoTracks()[0] ||
      output.document.body.children.length !== 1
    )
      throw Error('Wrong PC feed')
    console.log('Windows feed verified')
  }
  await wait(300)
  for (const mode of ['both', 'audio', 'video']) {
    for (const host of [true, false]) {
      if (mac === host) {
        $('mode').value = mode
        $('share').click()
        await until(() => local && $('route').textContent.startsWith(here))
        if (mac && output.document.querySelector('video').srcObject)
          throw Error('Stale OBS feed')
        if (
          local.getVideoTracks().length !== Number(mode !== 'audio') ||
          local.getAudioTracks().length !== Number(mode !== 'video')
        )
          throw Error('tracks')
      } else {
        await until(() => $('route').textContent.startsWith(there))
        if (mode !== 'audio') await until(() => video.videoWidth > 0)
        await wait(800)
        const stats = [...(await pc.getStats())]
          .map((x) => x[1])
          .filter((r) => r.type === 'inbound-rtp')
        console.log(mode, stats.map((r) => [r.kind, r.bytesReceived]).join(' '))
        if (
          mode !== 'video' &&
          !stats.some((r) => r.kind === 'audio' && r.bytesReceived > 0)
        )
          throw Error('audio')
      }
    }
  }
  if (mac) {
    const capture = navigator.mediaDevices.getDisplayMedia
    const requests = []
    navigator.mediaDevices.getDisplayMedia = async (opt) => {
      requests.push(opt)
      if (opt.audio)
        throw new DOMException('Invalid capture constraints', 'AbortError')
      return capture(opt)
    }
    $('mode').value = 'audio'
    $('share').click()
    await until(() => !$('share').disabled)
    if (local || $('captureError').hidden || requests.some((o) => !o.audio))
      throw Error('Audio privacy regression')
    $('mode').value = 'both'
    $('share').click()
    await until(() => !$('share').disabled)
    if (!local || activeMode !== 'video' || !$('captureError').hidden)
      throw Error('Fallback failed')
    console.log('Capture fallback passed')
  } else await until(() => $('route').textContent === 'Mac → PC')
  await wait(1200)
  console.log('PASS')
  window.close()
}
