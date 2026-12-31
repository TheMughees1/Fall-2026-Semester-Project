# Sightline — Fall 2026 Semester Project

## Project Summary

Sightline is an AI-powered learning and productivity platform built as our Fall 2026 semester project at The Islamia University of Bahawalpur. It brings many student tools together in one application, so a student can learn by seeing and doing, not only by reading.

## Features

- **Atlas Workspace** — the main dashboard from which all tools open, with search and recent tools.
- **Beyond the Sun / Cosmos** — an interactive star atlas and space exploration section.
- **Virtual Science Laboratory** — human anatomy, cell explorer, DNA, periodic table, molecular builder, and physics, circuit and mathematics labs.
- **Document Studio** — PDF editing, document scanning, quality enhancement, PDF to Word with English and Urdu OCR, and PDF comparison.
- **Vision Tools** — camera-based object detection and Pakistan Sign Language (PSL) recognition with 161 signs.
- **AI Studio** — AI chat and AI image generation.
- **Study Tools** — quizzes, MCQs, revision guides, flashcards and formula extraction.
- **Flights** — flight information and tracking tools.

## Technology

- HTML, CSS and JavaScript frontend
- Python local server (`app.py` and `modules/`)
- MediaPipe and OpenCV for camera and sign-language features
- PyMuPDF and Tesseract OCR for document tools
- Gemini and Cloudflare APIs for AI features (user's own keys, entered locally)

## How to Run

1. Install Python 3.12.
2. Install dependencies: `pip install -r requirements.txt`
3. Run: `python app.py` — or on Windows, double-click `START_SIGHTLINE.bat`.
4. Sightline opens in your browser.

For AI features, run `SETUP_AI_KEYS.bat` and enter your own Gemini / Cloudflare keys. Keys are stored locally only and are not part of this repository.

Note: this repository contains the project source code. Large bundled files from the complete Windows package (bundled Python runtime, model files, generated portable HTML and media assets) are not included here; they are part of the complete project ZIP.

## Group Details

1. Mughees Ur Rehman (1273)
2. Muzamil Sajjad (1288)
3. M Aftab Alam (1251)
4. Urwa Fatima (1186)
5. Javeria (1204)
6. Afza Chaudhry (1196)
7. Minahil Fatima (1200)

## Course / Submission

- **Project:** Fall-2026-Semester-Project
- **University:** The Islamia University of Bahawalpur
- **Program:** BS Artificial Intelligence
- **Submitted to:** Muzammil Ur Rehman
