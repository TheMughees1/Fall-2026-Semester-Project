import { Engine } from './inference.js'
let net
self.onmessage = async ({ data }) => {
  try {
    if (data.init) {
      const d = data.init,
        u = URL.createObjectURL(new Blob([d.tjs], { type: 'application/javascript' }))
      try {
        importScripts(u)
      } finally {
        URL.revokeObjectURL(u)
      }
      const tf = await self.tflite_web_api_ModuleFactory({ wasmBinary: d.wasm })
      net = new Engine(tf, d)
      postMessage({ ready: true })
      return
    }
    const { frame, mode, cut } = data
    const input = new OffscreenCanvas(frame.width, frame.height)
    input.getContext('2d').drawImage(frame, 0, 0)
    frame.close()
    const start = performance.now()
    const result = net[mode](input, cut)
    postMessage({ ...result, ms: performance.now() - start })
  } catch (e) {
    postMessage({ error: e.message })
  }
}
