SIGHTLINE 8 - INTEGRATED AI FEATURES

Extract the entire ZIP to a new folder. Run START_SIGHTLINE.bat.
The Sign reader, Objects and AI Studio now use the supplied integrations.
Open these tools from the workspace.

SIGN READER
Sign reader defaults to Pakistani Sign Language. Show one sign at a time
with up to two hands, then pause or lower your hands. Recognized words
are added to the transcript. Recognition depends on the supplied PSL
model and lighting. This is isolated-sign recognition, not full sentence
translation. The original gesture and number modes remain available.

AI STUDIO
Run START_SIGHTLINE.bat. Choose Gemini in the engine list and confirm
cloud consent. Use SETUP_AI_KEYS.bat to enter or replace credentials.
Gemini chat requires internet and may incur API charges. Chat and Think
are available. Live research remains available through existing engines.
The adapter uses gemini-flash-lite-latest by default. Set the
SIGHTLINE_GEMINI_MODEL environment variable to use another available model.
The Python workspace chatbot now uses Gemini.

OBJECTS
Objects now uses the supplied YOLO + World detector.
Install Python 3.12 and run SETUP_YOLO.bat.
Obtain the two Ultralytics model weights yolo11m.pt and
yolov8m-worldv2.pt and place them in the models folder. They were not
included in the supplied detection ZIP. Run START_YOLO.bat, open Objects
and select YOLO + World. This optional setup uses internet for packages
and may need additional model assets on first use. Model licences and
usage terms apply. It can be slower on CPU.
The original Sightline HTML standalone edition is unchanged. Integrated
PSL and Gemini features require the Python workspace.

LOCAL CREDENTIALS
Run SETUP_AI_KEYS.bat to enter or replace Gemini key, Cloudflare token
and account ID. Credentials are stored in local_credentials.json in
plaintext on this computer. Do not share that file. The portable ZIP
does not contain your credentials. Cloudflare image generation is
available under AI Studio > Image generator. Cloud services require
internet and may incur charges.
