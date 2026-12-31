// Static TesseractCore runs before this handler in the same worker.
let api, tess
self.onmessage = async ({ data }) => {
  try {
    if (data.assets) {
      tess = await self.TesseractCore({ TesseractProgress: () => {} })
      for (let [code, trained] of Object.entries(data.assets))
        tess.FS.writeFile('/' + code + '.traineddata', trained)
      api = new tess.TessBaseAPI()
      if (api.Init(null, data.lang, 1) !== 0) throw Error('OCR language initialization failed.')
      api.SetPageSegMode(3)
      postMessage({ ready: true })
    } else {
      tess.FS.writeFile('/input', data.image)
      if (api.SetImageFile(1, 0) === 1) throw Error('Unable to read the scan.')
      api.Recognize(null)
      postMessage({ data: { text: api.GetUTF8Text() } })
      api.Clear()
    }
  } catch (e) {
    postMessage({ error: e.message || 'OCR failed. Try a smaller page.' })
  }
}
