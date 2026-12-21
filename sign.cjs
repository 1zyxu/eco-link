const fs = require('node:fs'),
  crypto = require('node:crypto'),
  os = require('node:os')
const { digest, parse } = require('./app/updates.cjs')
async function sign() {
  const version = require('./package.json').version
  const manifest = { version }
  for (const name of ['EcoLink-Mac.zip', 'EcoLink-Windows.exe'])
    manifest[name] = await digest('release/' + name)
  const body = JSON.stringify(manifest)
  const key = fs.readFileSync(os.homedir() + '/.config/eco-link/release.pem')
  const envelope = {
    body,
    signature: crypto.sign(null, Buffer.from(body), key).toString('base64'),
  }
  parse(envelope, '0.0.0')
  fs.writeFileSync('release/update.json', JSON.stringify(envelope))
}
sign().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
