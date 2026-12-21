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
let isReceiving = false,
  activeMode = '',
  output,
  switchTimer
function syncOutput() {
  if (!output || output.closed) return
  const v = output.document.querySelector('video')
  if (v)
    v.srcObject = video.hidden ? null : new MediaStream(remote.getVideoTracks())
}
$('obs').onclick = () => {
  if (output && !output.closed) {
    output.close()
    return
  }
  const height = video.videoWidth
    ? Math.round((960 * video.videoHeight) / video.videoWidth)
    : 540
  output = window.open('about:blank', 'ecoOutput', 'width=960,height=' + height)
  if (!output) return notice('Could not open the OBS window.')
  const doc = output.document
  doc.title = 'Eco Link OBS'
  doc.body.style.cssText =
    'margin:0;background:black;overflow:hidden;-webkit-app-region:drag'
  const v = doc.createElement('video')
  v.autoplay = true
  v.muted = true
  v.playsInline = true
  v.style.cssText =
    'display:block;width:100vw;height:100vh;object-fit:contain;pointer-events:none'
  doc.body.appendChild(v)
  output.addEventListener('beforeunload', () => {
    $('obs').textContent = 'OBS output'
  })
  $('obs').textContent = 'Close OBS'
  syncOutput()
}
$('ask').onclick = () => {
  send({ requestSource: $('mode').value })
  notice('Requested sharing from ' + there)
}
function clearRequest() {
  clearTimeout(switchTimer)
  $('switchBox').hidden = true
}
$('no').onclick = () => {
  clearRequest()
  send({ refused: true })
}
$('yes').onclick = () => {
  $('mode').value = $('yes').dataset.mode
  $('mode').onchange()
  clearRequest()
  $('share').click()
}
function update(mode = '', incoming = false) {
  activeMode = mode
  isReceiving = incoming
  clearRequest()
  $('owner').textContent = mode
    ? 'Source · ' +
      (incoming ? there : here) +
      (incoming ? '' : ' (this device)')
    : 'Select a source'
  $('ask').hidden = incoming
  $('ask').textContent = 'Request ' + there + ' → ' + here
  $('fps').disabled = $('quality').disabled = mode === 'audio'

  $('route').textContent = mode
    ? incoming
      ? there + ' → ' + here
      : here + ' → ' + there
    : 'Connected'
  video.hidden = !(incoming && mode && mode !== 'audio')
  $('obs').hidden = video.hidden && (!output || output.closed)
  syncOutput()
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
    if (
      m.requestSource &&
      ['both', 'audio', 'video'].includes(m.requestSource)
    ) {
      clearRequest()
      $('question').textContent =
        there + ' requests your ' + labels[m.requestSource] + '.'
      $('yes').dataset.mode = m.requestSource
      $('switchBox').hidden = false
      switchTimer = setTimeout(() => $('no').click(), 30000)
      return
    }
    if (m.refused) return notice('Switch request declined or expired.')
    if (m.tune && local?.getVideoTracks().length && validProfile(m.tune)) {
      showProfile(m.tune)
      applyLive()
      return
    }
    if (m.profile && validProfile(m.profile)) showProfile(m.profile)
    if (m.mode && ['audio', 'video', 'both'].includes(m.mode)) {
      releaseStream()
      video.srcObject = new MediaStream(
        remote
          .getTracks()
          .filter((t) => m.mode === 'both' || t.kind === m.mode),
      )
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
function preferCodec(p) {
  const t = p.getTransceivers().find((t) => t.receiver.track.kind === 'video')
  try {
    const codecs = RTCRtpReceiver.getCapabilities('video').codecs
    const h264 = (c) =>
      c.mimeType === 'video/H264' &&
      c.sdpFmtpLine?.includes('packetization-mode=1')
    t.setCodecPreferences([
      ...codecs.filter(h264),
      ...codecs.filter((c) => !h264(c)),
    ])
  } catch {}
}
async function connect() {
  const p = (pc = new RTCPeerConnection({ iceServers: [] }))
  remote = new MediaStream()
  p.ontrack = (e) => {
    remote.addTrack(e.track)
    if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = 0
    if ('playoutDelayHint' in e.receiver) e.receiver.playoutDelayHint = 0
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
    preferCodec(p)
    bind(p.createDataChannel('controls'))
    await describe(p, await p.createOffer())
  } else p.ondatachannel = (e) => bind(e.channel)
}
eco.listen(async (type, m) => {
  try {
    if (type === 'captureFailure') captureFailure = m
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
        preferCodec(p)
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
      $('captureError').hidden = true
      releaseStream()
      channel = null
      output?.close()
      output = null
      $('obs').textContent = 'OBS output'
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
$('mode').onchange = () => {
  if (!activeMode)
    $('fps').disabled = $('quality').disabled = $('mode').value === 'audio'
}
const profiles = {
  auto: [1536, 864, 10],
  720: [1280, 720, 6],
  1080: [1920, 1080, 16],
  1440: [2560, 1440, 24],
}
function profile() {
  return { quality: $('quality').value, fps: parseInt($('fps').value) }
}
function validProfile(p) {
  return Object.hasOwn(profiles, p.quality) && [30, 60, 120].includes(p.fps)
}
function showProfile(p) {
  $('quality').value = p.quality
  $('fps').value = p.fps + ' fps'
}
let tuneQueue = Promise.resolve(),
  pressure = 0,
  reduced = false
async function tune(track, sender, p) {
  const [width, height, rate] = profiles[p.quality]
  const fps = p.fps
  track.contentHint = 'motion'
  try {
    await track.applyConstraints({
      width: { max: width },
      height: { max: height },
      frameRate: { ideal: fps, max: fps },
    })
  } catch (e) {
    if (!constraintError(e)) throw e
    await track
      .applyConstraints({ frameRate: { ideal: Math.min(60, fps) } })
      .catch(() => {})
  }
  if (sender.track !== track) return
  const params = sender.getParameters()
  if (!params.encodings.length) return
  params.degradationPreference = 'maintain-framerate'
  Object.assign(params.encodings[0], {
    maxBitrate: rate * 1000000 * (fps === 120 ? 1.35 : 1),
    maxFramerate: fps,
    scaleResolutionDownBy: Math.max(
      1,
      (track.getSettings().width || 0) / width,
      (track.getSettings().height || 0) / height,
    ),
  })
  await sender.setParameters(params)
}
function applyLive(auto = false) {
  const sender = pc
    ?.getTransceivers()
    .find((t) => t.sender.track?.kind === 'video')?.sender
  if (!sender) return
  const track = sender.track,
    p = profile()
  if (!auto) {
    pressure = 0
    reduced = false
  }
  tuneQueue = tuneQueue
    .then(async () => {
      if (sender.track !== track) return
      await tune(
        track,
        sender,
        reduced ? { quality: '720', fps: Math.min(60, p.fps) } : p,
      )
      if (!auto) send({ profile: p })
    })
    .catch((e) => notice('Video settings: ' + e.message))
}
$('quality').onchange = $('fps').onchange = () => {
  if (isReceiving) send({ tune: profile() })
  else applyLive()
}

let captureFailure = ''
function constraintError(e) {
  return (
    ['OverconstrainedError', 'TypeError'].includes(e.name) ||
    /invalid capture constraints/i.test(e.message)
  )
}
function captureMessage(text, settings = false) {
  $('captureText').textContent = text
  $('settings').hidden = !settings || !mac
  $('picker').hidden =
    !mac || captureFailure === 'session' || captureFailure === 'picker'
  $('captureError').hidden = false
}
$('settings').onclick = () => eco.send('screenSettings')
$('retry').onclick = () => $('share').click()
$('dismiss').onclick = () => ($('captureError').hidden = true)
async function startCapture(mode, id) {
  const request = (options) => navigator.mediaDevices.getDisplayMedia(options)
  if (mode === 'video') return request({ video: true, audio: false })
  try {
    return await request({ video: true, audio: true })
  } catch (e) {
    if (id !== sessionID || captureFailure || !constraintError(e)) throw e
    // A second audio format is safe for audio-only. Never substitute video for sound.
    if (mode === 'audio')
      return request({
        video: true,
        audio: { echoCancellation: false },
        systemAudio: 'include',
      })
    return request({ video: true, audio: false })
  }
}
$('share').onclick = () => share(false)
$('picker').onclick = () => share(true)
async function share(native) {
  if ($('share').disabled) return
  let mode = $('mode').value
  const { fps, quality } = profile(),
    id = ++sessionID
  let stream
  $('share').disabled = true
  $('captureError').hidden = true
  captureFailure = ''
  try {
    if (native) {
      if (!(await eco.picker(true)))
        throw Error('Reconnect before choosing a display.')
      try {
        if (id !== sessionID) return
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: mode !== 'video',
        })
      } finally {
        await eco.picker(false).catch(() => {})
      }
    } else stream = await startCapture(mode, id)
    if (id !== sessionID) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    if (mode !== 'audio' && !stream.getVideoTracks().length) {
      captureFailure = 'display'
      throw Error('Missing display')
    }
    if (mode === 'both' && !stream.getAudioTracks().length) {
      mode = 'video'
      $('mode').value = 'video'
      notice('System sound unavailable. Sharing screen only.')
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
      if (local !== stream) return
      await sender.replaceTrack(track)
      if (track.kind === 'video') {
        reduced = false
        pressure = 0
        await tune(track, sender, { fps, quality }).catch((e) =>
          notice('Video settings: ' + e.message),
        )
      }
    }
    if (local === stream) {
      send({ mode, profile: profile() })
      update(mode)
    }
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop())
    if (local === stream && stream) $('stop').click()
    if (id !== sessionID && !stream) return
    const permission = mac
      ? 'Allow Eco Link in Privacy & Security → Screen & System Audio Recording, then quit and reopen Eco Link.'
      : 'Allow screen capture, then try again.'
    if (captureFailure === 'picker')
      captureMessage('The system picker is unavailable. ' + permission, true)
    else if (native && ['NotAllowedError', 'AbortError'].includes(e.name))
      captureMessage(
        'No screen selected. Choose a screen or retry automatic capture.',
        true,
      )
    else if (captureFailure === 'session')
      captureMessage('Sharing session ended. Reconnect to your device.')
    else if (captureFailure === 'permission' || e.name === 'NotAllowedError')
      captureMessage(permission, true)
    else if (captureFailure === 'display' || captureFailure === 'source')
      captureMessage('No primary display available. ' + permission, true)
    else if (constraintError(e))
      captureMessage(
        mode === 'audio'
          ? 'System audio capture could not start. ' + permission
          : 'Display capture failed. ' + permission,
        true,
      )
    else captureMessage(e.message || 'Could not start capture. Try again.')
  } finally {
    $('share').disabled = false
  }
}
let prior
setInterval(async () => {
  const p = pc
  if (!p || !activeMode || activeMode === 'audio') return
  const stats = await p.getStats().catch(() => null)
  if (!stats || pc !== p) return
  const all = [...stats.values()]
  const r = all.find(
    (v) =>
      v.type === (isReceiving ? 'inbound-rtp' : 'outbound-rtp') &&
      v.kind === 'video' &&
      v.frameWidth,
  )
  if (!r) return
  const pair = all.find(
    (v) =>
      v.type === 'candidate-pair' && v.state === 'succeeded' && v.nominated,
  )
  const rtt = pair?.currentRoundTripTime
  const parts = [
    r.frameWidth + '×' + r.frameHeight,
    (r.framesPerSecond || 0) + ' fps',
  ]
  if (Number.isFinite(rtt)) parts.push(Math.round(rtt * 1000) + ' ms RTT')
  if (prior?.id === r.id) {
    const count = r.jitterBufferEmittedCount - prior.jitterBufferEmittedCount
    if (count > 0)
      parts.push(
        Math.round(
          (1000 * (r.jitterBufferDelay - prior.jitterBufferDelay)) / count,
        ) + ' ms buffer',
      )
    if (!isReceiving && profile().quality === 'auto') {
      const total = r.packetsSent - prior.packetsSent
      const wait =
        total > 0
          ? (r.totalPacketSendDelay - prior.totalPacketSendDelay) / total
          : 0
      const slow =
        r.qualityLimitationReason === 'cpu' || wait > 0.04 || rtt > 0.12
      pressure = slow ? Math.max(0, pressure) + 1 : Math.min(0, pressure) - 1
      if ((!reduced && pressure >= 3) || (reduced && pressure <= -15)) {
        reduced = !reduced
        pressure = 0
        applyLive(true)
      }
    }
  }
  if (reduced && !isReceiving) parts.push('Adaptive')
  prior = r
  $('stats').textContent = parts.join(' · ')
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
