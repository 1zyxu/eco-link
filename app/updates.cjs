const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto')
const { spawn, execFileSync } = require('node:child_process')
const { pipeline } = require('node:stream/promises')
const root = 'https://github.com/1zyxu/eco-link/releases'
const publicKey = fs.readFileSync(path.join(__dirname, 'public.txt'))
function parse(envelope, current, key = publicKey) {
  const { body, signature } = envelope
  if (
    !crypto.verify(
      null,
      Buffer.from(body),
      key,
      Buffer.from(signature, 'base64'),
    )
  )
    throw Error('Invalid release signature')
  const release = JSON.parse(body)
  if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(release.version))
    throw Error('Invalid version')
  const old = current.split('.').map(Number),
    next = release.version.split('.').map(Number)
  for (let i = 0; i < 3; i++)
    if (next[i] !== old[i]) return next[i] > old[i] ? release : null
  return null
}
async function digest(file) {
  const hash = crypto.createHash('sha256')
  await pipeline(fs.createReadStream(file), hash)
  return hash.digest('hex')
}
async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(600000) })
  if (!res.ok) throw Error('GitHub status ' + res.status)
  return res
}
function setup(app, w, emit, connected) {
  const { ipcMain } = require('electron')
  const mac = process.platform === 'darwin',
    name = mac ? 'EcoLink-Mac.zip' : 'EcoLink-Windows.exe'
  const cache = path.join(app.getPath('userData'), 'updates')
  const label = (t) => emit('update', t)
  let busy = false,
    ready
  async function check() {
    if (busy) return
    busy = true
    try {
      label('Checking…')
      const res = await get(root + '/latest/download/update.json')
      const release = parse(await res.json(), app.getVersion())
      if (!release) {
        label('v' + app.getVersion() + ' · Up to date')
        return
      }
      const { version } = release,
        hash = release[name]
      if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('Missing hash')
      fs.mkdirSync(cache, { recursive: true, mode: 0o700 })
      const file = path.join(cache, version + '-' + name)
      if (!fs.existsSync(file) || (await digest(file)) !== hash) {
        label('Downloading ' + version + '…')
        const response = await get(root + '/download/v' + version + '/' + name)
        await pipeline(
          response.body,
          fs.createWriteStream(file + '.part', { mode: 0o600 }),
        )
        if ((await digest(file + '.part')) !== hash) {
          fs.unlinkSync(file + '.part')
          throw Error('Download verification failed')
        }
        fs.renameSync(file + '.part', file)
      }
      ready = { version, file, hash }
      label('Install ' + version)
    } catch (e) {
      label('Retry update check')
      console.warn(e.message)
    } finally {
      busy = false
    }
  }
  async function install() {
    if (busy) return
    if (connected())
      return emit('notice', 'Disconnect from your device before installing.')
    busy = true
    try {
      label('Verifying…')
      const { file, hash } = ready
      if ((await digest(file)) !== hash) {
        ready = null
        throw Error('Update file changed')
      }
      if (connected()) throw Error('Disconnect before installing')
      if (mac) {
        const current = path.resolve(process.execPath, '../../..')
        const dir = fs.mkdtempSync(
          path.join(path.dirname(current), '.eco-update-'),
        )
        const old = path.join(dir, 'Previous.app'),
          fresh = path.join(dir, 'Eco Link.app')
        execFileSync('/usr/bin/ditto', ['-x', '-k', file, dir])
        execFileSync('/usr/bin/codesign', [
          '--verify',
          '--strict',
          '--deep',
          fresh,
        ])
        fs.renameSync(current, old)
        try {
          fs.renameSync(fresh, current)
        } catch (e) {
          fs.renameSync(old, current)
          throw e
        }
        app.relaunch()
      } else {
        const child = spawn(file, ['--updated'], {
          detached: true,
          stdio: 'ignore',
        })
        await new Promise((resolve, reject) => {
          child.once('error', reject)
          child.once('spawn', resolve)
        })
        child.unref()
      }
      app.quit()
    } catch (e) {
      console.warn(e.message)
      label(ready ? 'Install ' + ready.version : 'Retry update check')
      emit(
        'notice',
        'Installation failed. Check folder permissions or download the release from GitHub.',
      )
    } finally {
      busy = false
    }
  }
  ipcMain.on('updates', () => (ready ? install() : check()))
  w.webContents.once('did-finish-load', () => {
    label('v' + app.getVersion() + ' · Check updates')
    setTimeout(check, 3000)
  })
  setInterval(() => {
    if (!ready) check()
  }, 6 * 3600000).unref()
}
module.exports = { setup, parse, digest }
