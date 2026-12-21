const { generateKeyPairSync, sign } = require('node:crypto')
const assert = require('node:assert/strict')
const { parse } = require('./app/updates.cjs')
const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const body = JSON.stringify({ version: '1.10.0' })
const envelope = {
  body,
  signature: sign(null, Buffer.from(body), privateKey).toString('base64'),
}
assert.equal(parse(envelope, '1.9.9', publicKey).version, '1.10.0')
for (const v of ['1.10.0', '1.10.1', '2.0.0'])
  assert.equal(parse(envelope, v, publicKey), null)
assert.throws(() => parse(envelope, '1.0.0'), /signature/)
assert.throws(
  () => parse({ ...envelope, body: body + ' ' }, '1.0.0', publicKey),
  /signature/,
)
console.log('Version, signature and tamper checks passed')
