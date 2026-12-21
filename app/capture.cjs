// Keep the source authorization and Electron's one-shot callback in one place.
module.exports = function captureHandler({
  getSources,
  primary,
  authorized,
  report,
  screenStatus,
}) {
  return async (request, reply) => {
    let result = {}
    let reason = ''
    try {
      if (!request.videoRequested || !authorized(request.frame)) {
        reason = 'session'
      } else {
        const sources = await getSources({
          types: ['screen'],
          thumbnailSize: { width: 0, height: 0 },
        })
        const video =
          sources.find((s) => s.display_id === String(primary())) ||
          (sources.length === 1 ? sources[0] : undefined)
        if (!authorized(request.frame)) reason = 'session'
        else if (!video?.id) reason = 'display'
        else
          result = request.audioRequested
            ? { video, audio: 'loopback' }
            : { video }
      }
    } catch {
      reason = 'display'
    }
    if (
      reason === 'display' &&
      ['denied', 'restricted'].includes(screenStatus())
    )
      reason = 'permission'
    if (reason) report(reason)
    // Electron rejects the renderer promise and may also throw synchronously
    // when a requested source is unavailable. Never call reply twice.
    try {
      reply(result)
    } catch {
      if (!reason) report('source')
    }
  }
}
