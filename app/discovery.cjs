const dgram = require('node:dgram'),
  os = require('node:os'),
  crypto = require('node:crypto')
module.exports = function discover(mac, emit, available, callback) {
  const socket = dgram.createSocket('udp4')
  const port = mac ? 47840 : 47841,
    other = mac ? 47841 : 47840
  const devices = new Map()
  const pair = crypto.generateKeyPairSync('x25519')
  const id = pair.publicKey
    .export({ format: 'der', type: 'spki' })
    .toString('base64')
  const name = os
    .hostname()
    .replace(/\.local$/i, '')
    .slice(0, 64)
  const beacon = { app: 'eco2', mac, id, name, version: 2 }
  const info = Buffer.from(JSON.stringify(beacon))
  const proof = (key, token) =>
    crypto
      .createHmac(
        'sha256',
        crypto.diffieHellman({ privateKey: pair.privateKey, publicKey: key }),
      )
      .update('return:' + token)
      .digest('hex')
  function peers() {
    emit(
      'devices',
      [...devices.values()].map(({ id, name, ip }) => ({ id, name, ip })),
    )
  }
  function tick() {
    const now = Date.now()
    for (const [key, v] of devices) if (now - v.time > 7000) devices.delete(key)
    if (!available()) return
    peers()
    const targets = new Set(['255.255.255.255'])
    for (const n of Object.values(os.networkInterfaces()).flat()) {
      if (n.family !== 'IPv4' || n.internal || n.netmask === '255.255.255.255')
        continue
      const mask = n.netmask.split('.')
      targets.add(
        n.address
          .split('.')
          .map((b, i) => Number(b) | (255 - Number(mask[i])))
          .join('.'),
      )
    }
    for (const target of targets) socket.send(info, other, target, () => {})
  }
  socket.on('message', (data, r) => {
    if (r.port !== other || data.length > 512) return
    try {
      const m = JSON.parse(data)
      if (
        m.app !== 'eco2' ||
        m.mac !== !mac ||
        typeof m.name !== 'string' ||
        typeof m.id !== 'string' ||
        m.id.length !== 60
      )
        return
      if (devices.size >= 64 && !devices.has(m.id)) return
      const key = crypto.createPublicKey({
        format: 'der',
        type: 'spki',
        key: Buffer.from(m.id, 'base64'),
      })
      if (key.asymmetricKeyType !== 'x25519') return
      const existing = devices.get(m.id)
      if (existing && existing.ip === '127.0.0.1' && r.address !== '127.0.0.1')
        return
      devices.set(m.id, {
        reverse: m.version === 2,
        id: m.id,
        ip: r.address,
        time: Date.now(),
        key,
        name:
          m.name.replace(/[^\p{L}\p{N} ._()'-]/gu, '').slice(0, 64) || 'Device',
      })
      if (
        m.to === id &&
        available() &&
        typeof m.token === 'string' &&
        /^[0-9a-f]{32}$/.test(m.token) &&
        m.proof === proof(key, m.token)
      ) {
        callback(devices.get(m.id), m.token)
        return
      }
      if (available() && (!existing || existing.ip !== r.address)) {
        socket.send(info, other, r.address, () => {})
        peers()
      }
    } catch {}
  })
  socket.on('error', () =>
    emit(
      'notice',
      'Discovery unavailable. Close other copies and check local network access.',
    ),
  )
  socket.bind(port, '0.0.0.0', () => {
    socket.setBroadcast(true)
    socket.setTTL(1)
    tick()
    setInterval(tick, 1500).unref()
  })
  return {
    id,
    devices,
    requestReturn(device, token) {
      const packet = Buffer.from(
        JSON.stringify({
          ...beacon,
          to: device.id,
          token,
          proof: proof(device.key, token),
        }),
      )
      socket.send(packet, other, device.ip, () => {})
    },
    secret: (device) =>
      crypto.diffieHellman({
        privateKey: pair.privateKey,
        publicKey: device.key,
      }),
  }
}
