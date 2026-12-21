const { contextBridge, ipcRenderer: i } = require('electron')
contextBridge.exposeInMainWorld('eco', {
  picker: (on) => i.invoke('picker', on),
  mac: process.platform === 'darwin',
  send: (k, ...a) => {
    if (
      [
        'screenSettings',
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
