const assert = require('node:assert/strict')
const capture = require('./app/capture.cjs')
async function test() {
  const selected = { id: 'screen:1:0', display_id: '1' }
  let sources = [{ id: 'screen:2:0', display_id: '2' }, selected],
    status = 'granted',
    allowed = true,
    fail = false
  const messages = []
  const handler = capture({
    getSources: async () => {
      if (fail) throw Error('blocked')
      return sources
    },
    authorized: () => allowed,
    primary: () => 1,
    report: (r) => messages.push(r),
    screenStatus: () => status,
  })
  async function request(expected, error) {
    let replies = 0,
      result
    messages.length = 0
    await handler({ videoRequested: true, audioRequested: true }, (r) => {
      replies++
      result = r
      if (!r.video)
        throw TypeError('Video was requested, but no video stream was provided')
    })
    assert.equal(replies, 1)
    assert.deepEqual(result, expected)
    assert.deepEqual(messages, error ? [error] : [])
  }
  await request({ video: selected, audio: 'loopback' })
  sources = []
  await request({}, 'display')
  status = 'denied'
  await request({}, 'permission')
  fail = true
  await request({}, 'permission')
  allowed = false
  await request({}, 'session')
  console.log(
    'Capture source, permission, authorization and single-reply tests passed',
  )
}
test().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
