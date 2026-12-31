# Sightline Atlas 7.0 · Virtual Science Laboratory

The Science tab opens the same eight labs in the Python workspace and the offline HTML builds. No data service or account is required. In Windows, START_LABS.bat opens the full application at this tab. To share just the classroom activities offline, copy Science-Lab.html. Open the downloaded file in an up-to-date browser with JavaScript enabled.

## A five-minute demonstration

1. In Physics Simulator, choose Projectile. Set the initial height to 0 m, speed to 22 m/s and angle to 30°. Record the range. Ask for a prediction before changing the angle to 60°. The ideal model gives about 42.73 m for both on Earth. The arcs and flight times differ.
2. In Human Anatomy, choose Heart from the Organs list and select Isolate. Drag the heart to examine the vessels. Switch to Circulation and choose Follow blood flow. Ask which vessels return oxygenated blood from the lungs.
3. In Molecular Builder, choose Start empty. Add O and choose Fill H. Rotate the structure, read H₂O, then choose Carbon dioxide to contrast a bent molecule with a linear one.
4. In 3D Periodic Table, search for neon and then sodium. Compare the outer shells. In 3D table view, select a column and choose Inspect atom.
5. In Circuit Simulator, start with LED, then switch to RC charge. Pause at one time constant. Compare the capacitor voltage to the supply voltage. The fraction is approximately 0.632.
6. Choose Notebook, then Export report. An HTML report contains snapshots and observations. You can open it later and print to PDF.

CSV exports one row per observation. In the full Python workspace, Word report creates an editable DOCX with images and notes. Blank worksheet creates an A4 activity for each entry with the setup and discussion question. It leaves out snapshots, answers and recorded results so a class can perform the experiment. Both are generated in memory on this PC.

Teacher mode adds discussion guidance and larger type. Explanations can be revealed in both modes. Reports saved in teacher mode include the answer. The presentation icon expands the experiment. To exit, use the same icon or Escape. Rotate a 3D model by dragging. Zoom using the wheel, the + and − controls or a two-finger pinch. Recenter restores the original camera. WebGL2 is preferred. Software 3D is available on slower systems and has simpler lighting and labels.

The notebook is limited to 25 entries and the browser storage quota. Data is kept on this browser origin. A fresh Python launch normally uses a different local port. Export before closing the app, moving a file or switching devices. Private browsing and storage restrictions can erase observations. The notebook does not synchronise with a server.

## Model guide and limits

- Physics uses uniform gravity, vacuum motion, an ideal pendulum, point charges and the field around a long straight conductor. Pendulum motion uses fourth-order Runge–Kutta integration and a finite-amplitude period. The field arrows indicate direction. The scale of the arrows and colour intensity is illustrative.
- DNA Explorer uses a short fictional example to show complementary pairing, copying, transcription and translation. The timing, enzyme positions and strand movements are simplified. The chain ends at a stop codon. Step, pause or drag the timeline to compare stages.
- In the periodic table, the height of a column varies with the square root of the listed mass. Elements in the two lower rows retain their atomic numbers. Search by symbol, name or number and scroll the grid sideways on narrow screens. Electron counts are derived from the listed neutral configurations. Some superheavy-element values are predictions. A dash indicates an unavailable entry. Orbits and nucleus particles are schematic.
- Cell Explorer offers animal and plant cutaways. Choose a structure from the list or tap it in the view. Guided tour moves through the stops automatically. Sizes, shapes, counts and colours are chosen to keep the structures legible.
- Mathematics Visualizer accepts common arithmetic and elementary functions, with angles in radians. Use (x^2-1)/3 for a fraction. Derivatives use forward automatic differentiation. Signed integrals are Simpson estimates. Split intervals around discontinuities and compare only continuous pieces. A narrow feature, pole or sharp corner may be missed by sampling. The vector view shows sums, differences, dot products, angles and cross products.
- Circuit Simulator has a battery and up to two parallel paths with four slots each. Click a slot and choose a component, or drag a component to it. Use Wire to close unused slots. The ideal DC model has one initially uncharged capacitor per path, resistive loads and fixed LED voltage drops. Editing the circuit or opening its switch resets the charging history. Warnings flag model limits. This is an educational simulation.
- 3D Human Anatomy uses selected organs, grouped bone and muscle regions and major vessel pathways. Left and right refer to the subject. Red and blue illustrate oxygenation in the vessel view. The pulse and highlighted route compress the circulation cycle. Small branches, fine details and some connections are omitted or grouped. This simplified model is for class discussion only.
- Molecular Builder supports H, C, O, N, F, Cl, S and Br with common neutral bond capacities. Select an atom, choose Single, Double or Triple and add a neighbour. Fill H completes open positions. Undo reverts an edit. The builder models connected acyclic structures up to 24 atoms. Ring closure, charge, resonance, unusual valences and energy minimisation are outside the model. Formula and mass do not establish stability. Preset angles are approximate. Custom 3D layouts are illustrative.

## Data and attribution

Element values are from the NCBI PubChem Periodic Table of Elements, accessed 19 December 2026 (Pakistan time). The offline copy selects fields and expands noble-gas cores into shell populations.

https://pubchem.ncbi.nlm.nih.gov/periodic-table/
https://pubchem.ncbi.nlm.nih.gov/rest/pug/periodictable/CSV

Anatomy geometry and its rendered views are adapted from BodyParts3D, © The Database Center for Life Science, and Écorché by Charleeh, incorporating Z-Anatomy by Gauthier Kervyn and contributors. The upstream attribution file follows in the in-app credits and is also included as docs/Anatomy-Credits.md. Its references to model and tools directories describe the upstream repository. The Sightline adaptation selects meshes, adds organ and vessel surfaces from BodyParts3D 4.0, changes coordinates, reduces polygon counts, quantises vertices, groups regions, and supplies new colouring, framing and animation. The adapted anatomy assets (assets/body.bin, assets/body.json and the anatomy thumbnail) are distributed under CC BY-SA 4.0. Retain credit, indicate changes and share adapted geometry under the same licence.

https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
https://github.com/Charleeh/ecorche
https://www.z-anatomy.com/
https://creativecommons.org/licenses/by-sa/4.0/

## Further reading

- OpenStax Biology 2e, cell structure and gene expression
  https://openstax.org/books/biology-2e/pages/4-3-eukaryotic-cells
  https://openstax.org/books/biology-2e/pages/14-3-basics-of-dna-replication
  https://openstax.org/books/biology-2e/pages/15-5-ribosomes-and-protein-synthesis
- NHGRI genetics glossary
  https://www.genome.gov/genetics-glossary
- OpenStax Anatomy and Physiology 2e, organs and circulation
  https://openstax.org/details/books/anatomy-and-physiology-2e
- OpenStax Chemistry 2e, molecular structure
  https://openstax.org/books/chemistry-2e/pages/7-6-molecular-structure-and-polarity
- OpenStax University Physics, motion and electric circuits
  https://openstax.org/details/books/university-physics-volume-1
  https://openstax.org/details/books/university-physics-volume-2
- OpenStax Calculus, derivatives, integrals and multivariable graphs
  https://openstax.org/details/books/calculus-volume-1
  https://openstax.org/details/books/calculus-volume-3
