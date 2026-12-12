// One isolated worker per conversion. Terminating it frees the Wasm heap and MEMFS.
importScripts('./ffmpeg-core.js')

self.onmessage = async ({data: {tracks, format, aac}}) => {
  try {
    const ff = await createFFmpegCore()
    const inputs = []
    for (let i = 0; i < tracks.length; i++) {
      const path = 'track' + i
      ff.FS.writeFile(path, new Uint8Array(tracks[i]), {canOwn: true})
      inputs.push('-protocol_whitelist', 'file', '-i', path)
    }
    const output = 'result.' + format
    const audioOnly = format === 'mp3'
    const separate = tracks.length === 2
    const args = audioOnly
      ? ['-map','0:a:0','-c:a','libmp3lame','-b:a','320k']
      : ['-map','0:v:0','-map',separate ? '1:a:0?' : '0:a:0?', '-c:v','copy',
         ...(aac ? ['-c:a','copy'] : ['-c:a','aac','-b:a','320k'])]
    let last = 0
    ff.setProgress(({progress}) => {
      const percent = Math.min(99, Math.floor(progress * 100))
      if (percent >= last + 3) {
        last = percent
        self.postMessage({percent})
      }
    })
    // Inspect only output stream declarations. No filenames or media logs leave the worker.
    let writing = false, muted = true, video = false
    ff.setLogger(({message}) => {
      if (message.startsWith('Output #0,')) writing = true
      if (!writing || !message.includes('Stream #0:')) return
      if (message.includes('Audio:')) muted = false
      if (message.includes('Video:')) video = true
    })
    if (ff.exec('-loglevel','info', ...inputs, ...args, '-map_metadata','-1',output) !== 0) {
      throw Error('conversion')
    }
    tracks.forEach((_, i) => ff.FS.unlink('track' + i))
    if (audioOnly ? muted : !video) throw Error('invalid')
    const bytes = ff.FS.readFile(output)
    self.postMessage({bytes, muted}, [bytes.buffer])
  } catch {
    self.postMessage({error:true})
  }
}
