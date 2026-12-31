# Beyond the Sun • Sightline Cosmos

Use the Cosmos tab in Sightline or open Beyond-the-Sun.html directly in a current desktop or mobile browser. On Windows, START_COSMOS.bat opens this chapter inside the Python workspace. The complete tour runs without a network connection. The sources listed below are optional reading.

## Story

At sunset in Pakistan we ask how far a voice can travel. Both Voyagers really do carry an Urdu greeting. The first five chapters trace the setting of that message. The rest imagine leaving Voyager behind to visit other stars, then looking back at Earth. This is a guided visual essay, not a trajectory forecast. The English narration is synthetic. Select CC for English, Roman Urdu or no subtitles. Audio includes an original instrumental score and synthesized effects. There is no recording from Voyager in the soundtrack.

The film and interface were written for Sightline. Inspiration for the guided zoom and interactive map came from the Google Data Arts Team's 100,000 Stars, https://stars.chromeexperiments.com/ . This edition has its own story, scenes, 3D meshes, shaders, recordings, controls and data processing. It is not an official Google or NASA product.

## Interactive controls

- Play the film or use the chapter strip to jump directly to a scene. Press Space to pause, C for captions, M for mute, F for full screen or the left/right arrows for the previous/next chapter. Use the speed button to cycle speeds. The Sightline logo returns to the opening screen.
- Choose Explore stars. Drag, pinch or use the mouse wheel. The six scale presets range from the Sun to the galaxy. Named markers are clickable. Select a point in the star map, or use Find a star or planet to look up Sirius, Proxima Centauri, Vega, a HYG ID or the Hipparcos ID of a named entry. Use the back control to see the surrounding stars again.
- Rendering uses Three.js and WebGL 2. Enable graphics acceleration for best results. A reduced-graphics option is selected automatically when WebGL 2 cannot be created. It uses rendered chapter stills, continuous narration and a software-projected interactive star map with simpler planet views.

## Data and scale

The catalogue contains 109,401 entries, including the Sun. There are 461 entries with a proper name in this selection. Some are components of multiple systems or alternate labels. A catalogue is a sample of measured stars, biased toward brighter sources. It is not a census of the entire Milky Way. The quoted catalogue distances are historical estimates. Precision varies, and modern observations can differ. The tour uses rounded reference distances.

- HYG Database 4.1 by David Nash / Astronexus, https://github.com/astronexus/HYG-Database/tree/main/hyg . Data derived from Hipparcos, Yale Bright Star and Gliese catalogues. The original data and our adapted files (assets/hyg.bin and assets/names.json) are under Creative Commons Attribution-ShareAlike 4.0 International, https://creativecommons.org/licenses/by-sa/4.0/ . Changes include selection, rotation to Galactic axes, conversion to light-years, quantisation and retaining selected fields. Use web/catalogue.py with a local copy of https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv to reproduce the adaptation. Entries with a sentinel distance of 100000 parsecs are excluded. Coordinates are fixed in time.
- Each 11-byte record in hyg.bin holds three half precision floats in light-years (-Galactic X, Galactic Z, Galactic Y), B−V × 100 + 40 (255 for missing), apparent magnitude × 10 + 16 and a 24-bit HYG identifier, little-endian. Values are clipped to the byte range. Named entries also retain higher precision positions and original magnitudes separately. The display uses 200 scene units per light-year on the stellar map. Temperature estimates use the two-term relation in Ballesteros, 2012, https://doi.org/10.1209/0295-5075/97/34008 . These are approximate colour temperatures, not spectroscopic measurements. Dust, unusual spectra and unresolved companions can affect them.
- The background sky, Solar System layout, planetary motion, spacecraft, Oort Cloud, exoplanet phases, close-up stars, relative body sizes, apparent brightness and the galaxy beyond the catalogue are artistic models. The Sun and nearby stars are placed approximately 26,000 light-years from the Galactic centre. Speeds and local distances are compressed independently so that the story fits on screen. Light travel times in the narration are for actual astronomy, not the rendered distances. The Oort Cloud has not been directly observed.
- Earth surface data from Three.js examples, https://threejs.org/examples/textures/planets/earth_day_4096.jpg , https://threejs.org/examples/textures/planets/earth_night_4096.jpg and https://threejs.org/examples/textures/planets/earth_clouds_1024.png . Other visual fields are procedural. Chapter previews are renders of this project. English narration generated locally using the Piper en_US lessac medium voice with OpenVINO CPU synthesis, https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium . Only the finished audio is included. Music is an original synthesis with a repeating melodic figure, ambient chords and transition effects.

## Further reading • NASA Science

- Greetings in 55 languages, including Urdu https://science.nasa.gov/mission/voyager/golden-record-contents/greetings/
- Voyager 1 https://science.nasa.gov/mission/voyager/voyager-1/
- Pale Blue Dot https://science.nasa.gov/mission/voyager/voyager-1s-pale-blue-dot/
- Sun https://science.nasa.gov/sun/facts/
- Solar System https://science.nasa.gov/solar-system/solar-system-facts/
- Saturn https://science.nasa.gov/saturn/facts/ and https://science.nasa.gov/resource/dawns-early-light/
- Neptune https://science.nasa.gov/neptune/neptune-facts/
- Oort Cloud https://science.nasa.gov/solar-system/oort-cloud/facts/
- Proxima Centauri https://science.nasa.gov/exoplanets/other-stars-other-worlds/our-nearest-celestial-neighbor-an-exotic-3-star-system/
- Proxima b https://science.nasa.gov/exoplanet-catalog/proxima-centauri-b/
- Sirius https://science.nasa.gov/missions/hubble/measuring-a-white-dwarf-star/
- Star colours https://science.nasa.gov/image-article/apod-1998-august-29-orion-star-colours/
- Parallax https://science.nasa.gov/mission/hubble/multimedia/hubble-glossary/
- Milky Way https://science.nasa.gov/universe/stories/quick-reads/how-big-is-our-galaxy-the-milky-way/

