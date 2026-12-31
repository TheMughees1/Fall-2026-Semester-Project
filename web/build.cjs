// Build a small local-server template and a self-contained browser file.
const fs = require('node:fs'),
  path = require('node:path'),
  zlib = require('node:zlib')
const esbuild = require('esbuild'),
  lucide = require('lucide')
process.chdir(__dirname)
const nm = path.dirname(path.dirname(require.resolve('esbuild/package.json')))
const read = (f) => fs.readFileSync(f),
  str = (f) => read(f).toString(),
  vendor = (f) => read(nm + '/' + f)
const pack = (k, b, zip = true) =>
  '<script type="application/octet-stream" id="data-' +
  k +
  '" ' +
  (zip ? 'data-zip="1"' : '') +
  '>' +
  (zip ? zlib.gzipSync(b) : b).toString('base64') +
  '</script>'
const compile = (f, format = 'iife') =>
  Buffer.from(
    esbuild.buildSync({
      entryPoints: [f],
      absWorkingDir: __dirname,
      platform: 'browser',
      format,
      target: 'es2022',
      bundle: true,
      write: false,
      minify: true,
      legalComments: 'inline',
      external: ['node:fs', 'module', 'fs', 'node:module', 'node:path'],
      nodePaths: [nm],
      logLimit: 3,
    }).outputFiles[0].contents,
  )
const app = compile('app.js')
  .toString()
  .replace(/<\/script/gi, '<\\/script')
const iconIds =
  'LayoutGrid Hand Scan Sparkles Network Layers Files BookOpen Search ArrowUpRight Moon Sun CircleHelp ArrowLeft Download Video Square ImagePlus CirclePlay Plus Volume2 Undo2 Trash2 Check RefreshCw ArrowRight ChevronLeft ChevronRight ArrowUp ArrowDown RotateCcw FileUp NotebookPen MessagesSquare FileText FileOutput Image Images Sheet Presentation Combine Scissors Minimize2 ArrowDownUp RotateCw Stamp ListOrdered TextSelect ScanText LockKeyhole LockKeyholeOpen FileCheck2 ListChecks Calculator Printer Shuffle Sigma Send WandSparkles X Plane History Route Radio ChevronDown Pause Info Maximize Globe Earth SlidersHorizontal Crosshair Play Minus Star Clock Orbit VolumeX SkipBack SkipForward ListVideo Captions BookOpenText ShieldCheck FlaskConical Microscope Atom Dna HeartPulse CircuitBoard ChartSpline Magnet GraduationCap Camera Rotate3d Lightbulb Boxes ArrowUpDown Minimize FilePenLine Signature ScanLine Eraser Columns2 Code2 MessageCircle Mail Highlighter Move Type PenLine Redo2 ZoomIn ZoomOut Crop Contrast CameraOff CheckCheck SlidersVertical BookMarked ClipboardCopy Eye Palette Link2 Copy ImageDown Ellipsis'.split(
    ' ',
  )
const icons = {}
for (const id of iconIds) {
  if (!lucide[id]) throw Error(id)
  icons[id] = lucide[id]
    .map(
      ([tag, attrs]) =>
        '<' +
        tag +
        ' ' +
        Object.entries(attrs)
          .map(([k, v]) => k + '="' + v + '"')
          .join(' ') +
        '/>',
    )
    .join('')
}
const fonts = { Space: 'space-grotesk', Manrope: 'manrope' }
const url = (f) => 'url(data:font/woff2;base64,' + vendor(f).toString('base64') + ')'
const type = Object.entries(fonts)
  .map(
    ([k, v]) =>
      '@font-face{font-family:' +
      k +
      ';font-weight:300 800;font-display:swap;src:' +
      url('@fontsource-variable/' + v + '/files/' + v + '-latin-wght-normal.woff2') +
      ' format("woff2")}',
  )
  .join('')
const math = vendor('katex/dist/katex.min.css')
  .toString()
  .replace(
    /src:url\((fonts\/[^)]+\.woff2)\)[^}]+/g,
    (_, p) => 'src:' + url('katex/dist/' + p) + ' format("woff2")',
  )
const css =
  type +
  math +
  str('style.css').replace(
    'var(--art)',
    () => 'url(data:image/png;base64,' + read('../assets/modules.png').toString('base64') + ')',
  )
const topo = require('topojson-client'),
  geo = JSON.parse(vendor('world-atlas/countries-50m.json'))
const boundaries = topo
  .mesh(geo, geo.objects.countries)
  .coordinates.map((line) => line.map((pair) => pair.map((coord) => +coord.toFixed(3))))
let common = pack('boundaries', Buffer.from(JSON.stringify(boundaries)))
for (const id of ['day', 'night']) common += pack(id, read('../assets/' + id + '.jpg'), false)
for (const id of ['airports', 'observations']) common += pack(id, read('../assets/' + id + '.json'))

const mapAssets = common
let cosmosAssets = ''
for (const file of [
  'clouds.png',
  'ether.webp',
  'plasma.webp',
  'spiral.webp',
  'beyond.mp3',
  'hyg.bin',
  'names.json',
]) {
  cosmosAssets += pack(
    file.split('.')[0],
    read('../assets/' + file),
    file.endsWith('.json') || file.endsWith('.bin'),
  )
}
for (let i = -1; i < 14; i++)
  cosmosAssets += pack('cc' + i, read('../assets/stills/chapter' + i + '.webp'), false)
const cosmosNotes = str('../docs/Cosmos.md')

for (const f of fs.readdirSync('../samples').filter((f) => /\.(jpg|pdf)$/.test(f)))
  common += pack('img_' + f.split('.')[0], read('../samples/' + f), false)
const deps = Object.keys(require('./package.json').dependencies)
let license =
  'Sightline Atlas 8.0\nModel and sample sources are listed below. The gesture submodels are extracted without modification. The anchor table is read from the object detector. The six illustrations were generated for this application. Physics notes were authored for this demonstration.\n' +
  str('../docs/Science.md') +
  str('../docs/Anatomy-Credits.md') +
  cosmosNotes +
  '\n' +
  str('../docs/Flight-data.md') +
  '\n' +
  str('../docs/models.json') +
  '\n\n' +
  str('../docs/Apache-2.0.txt') +
  '\nMuPDF\n' +
  str('../docs/AGPL-3.txt')
for (let dep of deps) {
  const info = JSON.parse(vendor(dep + '/package.json'))
  license += '\n\n' + dep + ' ' + info.version + ' https://www.npmjs.com/package/' + dep + '\n'
  for (let f of fs
    .readdirSync(nm + '/' + dep)
    .filter((x) => /^(LICENSE|NOTICE|COPYING|OFL)(\.\w+)?$/i.test(x)))
    if (fs.statSync(nm + '/' + dep + '/' + f).isFile()) license += vendor(dep + '/' + f).toString() + '\n'
}
fs.writeFileSync('../docs/Browser-Notices.txt', license)
let soloNotes = cosmosNotes
for (let dep of [
  'three',
  '@fontsource-variable/manrope',
  '@fontsource-variable/space-grotesk',
  'fflate',
  'lucide',
]) {
  for (let name of fs
    .readdirSync(nm + '/' + dep)
    .filter((f) => /^(LICENSE|NOTICE|OFL)(\.\w+)?$/i.test(f))) {
    soloNotes += '\n' + dep + '\n' + vendor(dep + '/' + name)
  }
}
cosmosAssets += pack('cc-notes', Buffer.from(soloNotes))
let labs = pack('body', read('../assets/body.bin')) + pack('body-index', read('../assets/body.json'))
const labNotes =
  str('../docs/Science.md') +
  '\n' +
  str('../docs/Anatomy-Credits.md') +
  '\n' +
  soloNotes.slice(cosmosNotes.length)
labs += pack('lab-sources', Buffer.from(labNotes))
for (const id of ['physics', 'dna', 'cell', 'periodic', 'circuit', 'math', 'anatomy', 'molecule']) {
  const file = '../assets/labs/' + id + '.webp'
  if (fs.existsSync(file)) labs += pack('lab-' + id, read(file), false)
}
const labPage = str('flight-template.html')
  .replace(/<body>[\s\S]*?<main/, '<body><main')
  .replace('Sightline · Flight tracker', 'Sightline · Virtual Science Laboratory')
  .replace('__STYLE__', () => type + str('style.css').replace('var(--art)', 'none') + str('labs/lab.css'))
  .replace('__ICONS__', () => JSON.stringify(icons))
  .replace('__BLOBS__', () => labs)
  .replace('__FLIGHT_TOKEN__', 'portable')
  .replace('__BUNDLE__', () =>
    compile('labs/entry.js')
      .toString()
      .replace(/<\/script/gi, '<\\/script'),
  )
fs.writeFileSync('../Science-Lab.html', labPage)
if (process.env.LAB_ONLY === '1') process.exit(0)
common += labs
common += cosmosAssets + pack('credits', Buffer.from(license))
const cosmosPage = str('flight-template.html')
  .replace(/<body>[\s\S]*?<main/, '<body><main')
  .replace('Sightline · Flight tracker', 'Beyond the Sun • Sightline Cosmos')
  .replace('__STYLE__', () => type + str('style.css').replace('var(--art)', 'none') + str('cosmos.css'))
  .replace('__ICONS__', () => JSON.stringify(icons))
  .replace(
    '__BLOBS__',
    () =>
      cosmosAssets +
      pack('day', read('../assets/day.jpg'), false) +
      pack('night', read('../assets/night.jpg'), false),
  )
  .replace('__FLIGHT_TOKEN__', 'portable')
  .replace('__BUNDLE__', () =>
    compile('cosmos-entry.js')
      .toString()
      .replace(/<\/script/gi, '<\\/script'),
  )
fs.writeFileSync('../Beyond-the-Sun.html', cosmosPage)
if (process.env.COSMOS_ONLY === '1') process.exit(0)

let template = str('template.html')
  .replace(
    '__STYLE__',
    () =>
      css +
      '\n' +
      str('flights.css') +
      str('cosmos.css') +
      str('labs/lab.css') +
      str('workspace.css') +
      str('studio.css'),
  )
  .replace('__ICONS__', () => JSON.stringify(icons))
  .replace('__BUNDLE__', () => app)
common +=
  pack('portable', compile('portable.js', 'esm')) +
  pack('mu_js', compile(nm + '/mupdf/dist/mupdf.js', 'esm')) +
  pack('mu_wasm', vendor('mupdf/dist/mupdf-wasm.wasm'))
const thin = template.replace('__BLOBS__', () => common)
if (thin.split('__LOCAL_TOKEN__').length !== 2) throw Error('Invalid token marker')
const prefix = '@tensorflow/tfjs-tflite/wasm/tflite_web_api_cc_simd'
let heavy =
  pack('worker', compile('worker.js')) +
  pack('tjs', vendor(prefix + '.js')) +
  pack('wasm', vendor(prefix + '.wasm')) +
  pack('objects', read('../models/objects.tflite'))
for (let f of fs.readdirSync('submodels').filter((f) => /\.(bin|tflite)$/.test(f)))
  heavy += pack(f.split('.')[0], read('submodels/' + f))
heavy += pack('mathworker', compile('math-worker.js'))
heavy += pack(
  'ocr_worker',
  Buffer.concat([
    vendor('tesseract.js-core/tesseract-core-lstm.wasm.js'),
    Buffer.from('\n;'),
    read('ocr-worker.js'),
  ]),
)
for (const lang of ['eng', 'urd']) heavy += pack(lang, read('../tessdata/' + lang + '.traineddata'))
const out = template.replace('__BLOBS__', () => common + heavy).replace('__LOCAL_TOKEN__', 'portable')
fs.writeFileSync('../assets/workspace.template', thin)
fs.writeFileSync('../Sightline-Atlas.html', out)
console.log('Prepared', out.length, 'characters, local version', thin.length)
const paired = str('flight-template.html')
  .replace('__STYLE__', () => type + str('style.css').replace('var(--art)', 'none') + str('flights.css'))
  .replace('__ICONS__', () => JSON.stringify(icons))
  .replace('__BLOBS__', () => mapAssets + pack('credits', Buffer.from(license)))
  .replace('__BUNDLE__', () =>
    compile('flight-entry.js')
      .toString()
      .replace(/<\/script/gi, '<\\/script'),
  )
fs.writeFileSync('../assets/flight.template', paired)
