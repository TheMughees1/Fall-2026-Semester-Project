# Sightline Atlas 8.0

A local study and vision workspace. An integrated flight tracker, six illustrated sections and a dedicated Solver shortcut share a single browser interface. The Python edition supplies the complete calculation engine, Office conversion support and optional generative providers. The single-file edition has its own embedded browser engines.

## Virtual Science Laboratory

Use `python app.py --labs` to open the science gallery. The dashboard and offline build share `web/labs/index.js`. Each lab has its own module under `web/labs/`. Numerical routines are in `engine.js`. Three.js and the CPU renderer share `stage.js`. The local `POST /api/lab-report` endpoint calls `modules/science_lab.py` to generate in-memory Word documents. Exports also work in offline HTML as CSV, HTML or browser print. See [Science.md](Science.md) for teaching notes and attribution.

`web/labs/elements.py` refreshes the prebuilt element JSON from a PubChem periodic table CSV passed as its only argument. The binary anatomy file uses the order in `assets/body.json`. Each segment has packed little-endian XYZ int16 triplets followed by triangle-index uint16 triplets. Divide coordinates by 1000 for scene units. The web build embeds these files and the lab thumbnails. The normal rebuild emits the full workspace, server templates, Cosmos and Science-Lab.html. With the web dependencies installed, run `node labs/test-engine.cjs` in `web` for numerical checks.

## Cosmos

Run `python app.py --cosmos` or open `Beyond-the-Sun.html`. The interactive film shares a module with the workspace. See [Cosmos.md](Cosmos.md) for data and credit details. No remote runtime requests or narration models are needed. The film audio and photos are embedded.

- `web/cosmos.js` runs the transport, pointer events, keyboard controls and accessibility shortcuts.
- `web/astronomy.js` decodes HYG data, interpolates the 3D camera and provides the scale presets. `web/celestial.js` and `web/cosmos-engine.js` implement geometry, lighting, GLSL and materials. `web/cosmos-lite.js` is the reduced-graphics renderer.
- `web/tour.json` pairs chapter and line times with English and Roman Urdu captions. `assets/beyond.mp3` is the 22.05 kHz stereo soundtrack. A plain-text bilingual transcript is in `docs/Transcript.txt`.
- `web/surfaces.cjs` optionally bakes new procedural fields using ffmpeg. Existing files are shipped. `web/build.cjs` assembles the integrated HTML, standalone Cosmos file and local templates. It also updates the credits.
- `tests/test_cosmos.py` checks the catalogue, captions, timings and embedded files.

## Flight tracker

Choose **Flights** inside the app or run `START_FLIGHTS.bat` to launch the full Python workspace at its flight tracker. The separate `flight_viewer.py` serves the portable UI with a flight endpoint. The optional phone launcher uses its flights-only page.

| Mode | Coverage and behaviour |
| --- | --- |
| World hubs | Default keyless Python mode. Samples 30 busy airport regions on six continents sequentially. This is a rolling sample. Each region covers 230 nautical miles. A full cycle takes at least 55 seconds plus response times. |
| Scan this area | Drag the globe or choose an airport and request reports within 230 nautical miles. This view polls after approximately 11 seconds. No aircraft can mean there are no recent reports in the selected area. |
| Find worldwide | Query the network for a callsign, registration or ICAO hex, even when it lies outside the current hub sample. A radio callsign may differ from a ticket number. |
| AirLabs global | Use `python app.py --airlabs`, `START_GLOBAL.bat` or the optional AIRLABS_API_KEY environment variable. Choose Flights. Each refresh can consume a provider request. Automatic refresh is about every 90 seconds. Data fields and returned coverage depend on your personal plan. |
| Receiver snapshot | Already eligible adsb.fi receiver users may set SIGHTLINE_ADSBFI_FEEDER=1 for the whole-network endpoint. The application waits at least 36 seconds between refreshes. |
| Recorded atlas | The stand-alone HTML starts with 2,196 dated aircraft records from adsb.lol. PIA758 has five observations. Play at 8× or scrub the short recorded segment. The route guide between LHR and LHE is based on a callsign association. This sample is not a recording of the whole trip. |

The globe uses an orthographic projection, 4096 × 2048 satellite textures and generalized vector coastlines. It uses WebGL 2 when supported and a CPU renderer with a software depth buffer otherwise. Drag, pinch or use the mouse wheel, plus and minus or keyboard arrows. The model inspector presents a generic three-dimensional twin-engine jet. The icon size and model are illustrative. The altitude field comes from the report. Day and night views switch static imagery and do not simulate current illumination.

The count represents aircraft in the active filter. In view counts reports on the visible side of the globe, including aircraft sharing space at low zoom. Zoom in to separate overlapping symbols. Gold marks high aircraft above 27,000 ft, blue marks lower reports and grey marks ground or delayed data. The cyan line joins observed locations. Dashed gold is an airport-to-airport guide. Speed and track can advance a fresh live icon for up to 17 seconds. The last report time remains visible. Old data is marked delayed or dropped. Flight lists and route matches may be incomplete. Aircraft with no position are omitted. The map cannot show aircraft outside coverage or missing upstream. It is a personal educational viewer, unsuitable for safety or navigation.

Source switching clears the previous traffic table. Pausing or hiding the tab stops further automatic polling while inactive. The server applies input validation, a per-process rate limiter, a small cache and upstream retry cooldowns. Exact flight lookup sends the entered identifier to adsb.fi. An explicit route lookup sends only a selected callsign to adsbdb. Favorites are kept in this browser. CSV downloads are available for the recorded dataset. See [flight data and licenses](Flight-data.md).

For live viewing on your phone, run `START_PHONE.bat` or `python flight_viewer.py --phone` on the same trusted private Wi-Fi. Select **Pair phone** on the computer and scan the QR. This optional HTTP server binds a private address with a temporary random URL. It only serves the flight viewer and public flight queries. It never grants access to the full Python app, cloud credentials, study materials or camera. Use your own network and close the terminal after the presentation. A guest Wi-Fi network that isolates clients can prevent pairing.

Directly opening the HTML file runs recorded mode with an optional **Connect live** entry for AirLabs. In this mode a personal key is supplied by the user and sent directly from the browser to the provider in the request URL. It is never stored by Sightline. Providers can log URLs. Prefer the Python launch option for a private terminal prompt. Do not distribute keys.



## Launch and development setup

On Windows x64, choose **Extract All** and run `START_SIGHTLINE.bat`. The package contains the complete application and its private Python 3.12.10 runtime. The minimal startup guide is `README.txt` at the root. You can also use `runtime/python.exe -B -X utf8 app.py --no-browser` from the application directory.

Optional development outside the packaged Windows runtime uses 64-bit Python 3.12 or 3.11. Run from the directory containing `app.py`.

```sh
python -m venv .venv
# Windows
.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements.txt
.venv\Scripts\python.exe -B -X utf8 app.py
# Linux or macOS
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
.venv/bin/python -B -X utf8 app.py
```

Use a platform for which the pinned packages have wheels. On Linux, OpenCV may require system graphics libraries. The server chooses a free loopback port and prints its address. `--no-browser` disables automatic opening. Ctrl+C stops it. The header in the browser is supplied by `assets/workspace.template`. Do not open that internal template directly.

The self-contained `Sightline-Atlas.html` is also in the distribution. Open the file in a recent browser with WebAssembly SIMD, Web Workers, OffscreenCanvas and JavaScript. Some mobile file managers disable scripts, camera permissions, blob workers or downloads in their preview. Open the saved file in a full browser. If a phone disallows camera use, use photo input or the built-in examples. The portable browser mode runs the packaged models independently of Python.

## Source map

| File under `modules/` | Responsibility |
| --- | --- |
| `flight_tracker.py` | Validated ADS-B queries, optional global feeds and throttling |
| `sign_recognition.py` | MediaPipe gesture recognizer, 21 landmarks, digit heuristics and hold/release gate |
| `object_detection.py` | EfficientDet-Lite0 labels, confidence, normalized boxes and counts |
| `creative_tools.py` | Chat history and image requests with individual local or cloud adapters |
| `quiz_mindmap.py` | Source-based cloze MCQs, distractors, topic frequency and co-occurrence |
| `study_tools.py` | Equations, definitions, flashcards and term extraction |
| `equation_solver.py` | Restricted notation parser, exact SymPy algebra, calculus, equation and verification steps |
| `math_runner.py` | Single-job subprocess with a 14-second timeout |
| `pdf_tools.py` | PDF dispatch, file checks, OCR, page editing and encryption |
| `conversions.py` | Office, image and PDF conversion functions |
| `text_search.py` | Extractive summary and BM25-style page search |
| `common.py` and `api.py` | Limits, model integrity, validation and routing |

The tracker uses `web/flights.js` for controls and refresh, `web/flight-data.js` for coordinates and interpolation, `web/globe.js` for 3D rendering and `web/flight-entry.js` for pairing. The remaining interface is split across `web/app.js`, `vision.js`, `creative.js`, `study.js`, `math.js`, `pdf.js` and CSS. Local-only browser engines live in `web/portable.js`, `analysis.js`, `inference.js` and the workers. The Python and browser editions share UI code. The browser coordinates camera permissions, overlays, debounce timing, interactive results and downloads.

## Solver

Use ordinary typed notation. Powers use `^` or `**`. Write products explicitly for clarity. Variables are single letters. Lowercase `e` and `i` are constants. Use `pi`, `sqrt`, `log`, `exp`, `sin` and `cos`. Angles use radians. An expression without an equals sign in equation mode is set equal to zero. Put systems on separate lines and give variables as `x,y`. Use one variable for scalar operations.

| Example | Python operation | Expected result |
| --- | --- | --- |
| `3(x-2)=9` | Solve | `x = 5` |
| `x^2-5x+6=0` | Solve | `2, 3` |
| `sqrt(x+4)=x-2` | Solve | `5` after discarding the extraneous root |
| `x^2+1=0` | Solve with complex domain | `-i, i` |
| `2x+y=5; x-y=1` | Simultaneous equations | `x=2, y=1` |
| `sin(x^2)` | Derivative | `2x cos(x^2)` |
| `3x^2` with bounds 0 and 2 | Integral | `8` |
| `sin(x)/x` approaching 0 | Limit | `1` |
| `cos(x)=x` starting at 1 | Numerical root | Approximately `0.7390851332` |
| `y''-3y'+2y=0` | Differential equation | `C1 exp(x) + C2 exp(2x)` |

Python supports linear first-order ODEs and second-order linear ODEs with constant coefficients in x. It attempts polynomial and transcendental equations, rational expressions, derivatives up to order five, single-variable integrals and one-sided limits. Use up to five linear or three nonlinear unknowns. Very long tasks, special functions, implicit branches and unsupported forms can need a manual method. A numerical result is one root near a guess. Symbolic answers involving parameters can depend on further assumptions. Verify domains and singularities. The portable edition uses Nerdamer and covers a smaller subset, especially for systems, periodic solutions and calculus. It does not include ODE mode.

The solution panel offers a printable version with rendered mathematics and TXT output with LaTeX notation. The browser print dialog provides Save as PDF on supported platforms. The formula extractor finds written formulas in notes and can pass them to Solver. Check the unknown and operator notation after OCR.

## Camera and learning

The sign reader maps Open Palm, Closed Fist, Pointing Up, Thumb Up, Thumb Down, Victory and I Love You to editable short phrases. It also estimates ASL digits 1–5 from finger geometry. It is a limited static-hand vocabulary. It cannot interpret continuous ASL or Pakistan Sign Language. Hold one sign, release and repeat. The transcript is editable. Speech output depends on installed browser voices. Use the included photo samples for rehearsal.

Object detection covers the trained label set. Each frame is counted independently. Confidence and number estimates can change with distance and lighting. Downloads include annotated PNGs and CSV boxes as fractions of frame width and height.

Import plain text, Markdown, DOCX or selectable PDF text into study tools. A short keyword without source sentences may be insufficient to build a quiz. Use the physics sample to see a complete example. For scans, use OCR and transfer the output. Quizzes and flashcards are generated from source wording. Review the distractors, OCR and extracted equations before grading. Mind map branches link to supporting sentences. Card progress and conversations stay in the tab until refreshed. Download them before leaving.

## Document studio

The workspace and PDF directory share web/workspace.js. The six new views in web/studio.js and web/scan.js work locally in both releases. Browser-side PDF rendering and export reuse MuPDF and pdf-lib via web/portable.js. The Python edition includes the same lazy browser bundle for preview, comparison and markup. It uses modules/pdf_tools.py and modules/conversions.py for conversions and scanned DOCX. The HTML build uses its embedded OCR worker.

- web/filters.js implements a connected-component page estimate, a four-point projective warp with bilinear resampling, integral-image illumination correction and local sharpening. Always confirm corners. Original in the scan preview refers to the cropped page before tone adjustments. Photo and PDF previews have bounded resolution. Scans are raster outputs.
- web/paper-engine.js renders pages for editing. Standard edits overlay the source. A line replacement paints a white area and reflows a single line to fit that area. The page can be rasterised. A last simple Latin text label can remain selectable. The editor does not reconstruct PDF typography or paragraph flow.
- A Redact mark forces a new raster-only document. Ordinary overlays, highlighting, white fills and line edits are unsuitable for hiding information. Review the output manually. A drawn signature has no signing certificate.
- Compare PDFs uses raster differences with a configurable threshold. Changes in position, rendering or page aspect can affect the overlay. It cannot validate authenticity.
- The WhatsApp and email links in contacts() use supplied public contact details. No message is sent automatically. Change the links before redistributing a differently branded version.
- The source build ships both the full HTML and a local template, plus the previous self-contained lab and Cosmos pages. START_DOCUMENTS.bat opens the same local server at #pdf.

## PDF priorities

1. **AI and conversion** covers local summaries, page-cited document chat, PDF to DOCX, DOCX to PDF, JPG, PNG, images to PDF, Excel and PowerPoint.
2. **File management** covers ordered merges, page extraction, separate-page ZIPs and three compression profiles.
3. **Editing** covers deletion, reordering, rotation, watermarking, page numbering, text extraction and Tesseract OCR in English and Urdu.
4. **Security** covers AES-256 protection and removal of a known opening password on authorized files.

Set ranges such as `1,3-5` or `5-1`. Omit the range for all pages. Rearranging requires each page exactly once. Dragging or selecting more files appends to the merge list. Arrows change the final order. Merging encrypted files expects one shared password. Process them separately if the passwords differ.

Each request accepts up to 24 files and a combined 32 MiB. The normal PDF limit is 350 pages. OCR accepts up to 25 pages per run. Generated file size is capped at 72 MiB. Start with one page at 150–180 DPI for mobile or scanned material. Reduced DPI can help with large pages. The server works on in-memory copies. Saving or editing may invalidate digital signatures or remove existing encryption. Use Protect PDF on the output when needed and retain the original.

Editable Word output reflows text. The visual option renders pages as pictures. The Python DOCX reader handles ordinary paragraphs, tables and inline images. Browser Word-to-PDF is a basic text reflow. Spreadsheets depend on visible table and text coordinates. Each PowerPoint slide contains a page image plus available text in speaker notes. Browser compression may flatten pages in Balanced or Smaller mode. Choose Lossless to retain searchable text. A smaller file cannot always be produced. The app reports when it keeps the original size.

## AI setup and data flow

The offline notes chat returns excerpts. Offline illustration draws procedural scenes from supported words. Generative features require one of the following providers in the Python app.

- For private local chat, install Ollama separately. Pull `qwen2.5:3b` and run its server at `127.0.0.1:11434`. Use `SIGHTLINE_OLLAMA_MODEL` to select another locally installed model.
- For local images, run a separate Stable Diffusion WebUI installation with its own model and `--api` on `127.0.0.1:7860`. Select Stable Diffusion. Local model weights are not bundled.
- To use OpenAI, launch `START_AI.bat` or `python app.py --ai`. Enter a personal API key at the hidden prompt and select OpenAI inside the app. Another option is the process environment variable `OPENAI_API_KEY`. No API credentials are shipped. Requests use the selected provider and may incur charges. The UI requires a separate opt-in for cloud transmission. Configure model IDs through `SIGHTLINE_TEXT_MODEL` and `SIGHTLINE_IMAGE_MODEL` if needed. API access, pricing and availability depend on your account. See [Responses API](https://platform.openai.com/docs/api-reference/responses) and [Image generation](https://platform.openai.com/docs/guides/image-generation).

The full app listens only on 127.0.0.1. The separate, opt-in phone viewer is described above. Browser requests to the Python server must carry a per-launch token and the matching origin. No documents or camera images are uploaded by the server to AI providers by default. The optional PDF explanation sends the question and selected excerpts to the chosen provider. AI chat sends the recent conversation and image generation sends your prompt. Browser speech may use a device or online voice chosen by your system. Only use a camera with consent. Avoid submitting sensitive material.

## Verify and develop

Keep a clean release copy. Run `python verify.py` on the untouched extracted archive. It compares SHA-256 hashes and checks Python syntax. The Windows bundle also checks its runtime. Editing a file after extraction intentionally changes its checksum. The supplied manifest detects accidental changes and incomplete extractions. Retain an independent copy of your original download.

Use `CHECK_SETUP.bat` or run `python -B -m unittest discover -s tests -v` using the same environment as the application. The suite covers real model predictions on local samples, Office reopen checks, pages and OCR, password round trips, input rejection, mathematics, loopback requests and offline mocks for provider contracts. It does not contact paid services. The GitHub Actions workflow runs on Windows and Linux when you push the source tree to your own repository. Keep keys, the Windows runtime and virtual environments out of Git.

The built HTML and server template are included. Rebuilding the UI is only necessary after changing web sources. Use Python 3.12, Node.js 22 or 24 and npm.

```sh
cd web
npm ci --legacy-peer-deps
python prepare.py
npm run build
```

The browser build embeds the illustrations, fonts, WASM libraries, test samples, hand and object models and OCR dictionaries. The Python server template loads models through Python on demand. The release manifest describes the shipped snapshot, so after source edits use the tests to verify functionality.

## Components and notices

The source URLs and hashes for the Google MediaPipe assets and Tesseract trained data appear in `docs/models.json`. Browser license texts are in `docs/Browser-Notices.txt`. MuPDF and PyMuPDF are used under the included AGPL terms in `docs/AGPL-3.txt`. Review the applicable distribution obligations before publishing. The Windows distribution includes Python's license, runtime source hashes, the embedded Python package checksum, dependency licenses and browser notices. The runtime is private to this folder. No GitHub repository was published by this package.


## AI Studio 7.1

The Python route in modules/research.py checks /api/tags on loopback and never returns an API key. The OpenAI path uses the Responses API with store disabled. Chat reads SIGHTLINE_TEXT_MODEL (default gpt-4.1-mini). Think and Research use SIGHTLINE_REASON_MODEL (default gpt-5-mini). The latter mode requires web_search and checks for a completed call and URL citations. These checks do not verify the content of a cited page. Wikipedia requests use the MediaWiki Action API. The local model receives up to three introductory excerpts and the conversation. Wikipedia excerpts are from linked article contributors under https://creativecommons.org/licenses/by-sa/4.0/ and may be truncated. See https://developers.openai.com/api/docs/guides/tools-web-search/ and https://docs.ollama.com/api/chat .
