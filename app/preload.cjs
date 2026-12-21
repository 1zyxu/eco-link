const { contextBridge, ipcRenderer: i } = require('electron')
contextBridge.exposeInMainWorld('eco', {
  mac: process.platform === 'darwin',
  send: (k, ...a) => {
    if (
      [
        'start',
        'accept',
        'decline',
        'pointer',
        'updates',
        'access',
        'key',
        'signal',
        'exit',
        'full',
      ].includes(k)
    )
      i.send(k, ...a)
  },
  listen: (f) => i.on('event', (_, ...a) => f(...a)),
})
