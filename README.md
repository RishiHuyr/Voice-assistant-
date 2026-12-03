# Orvya — Voice-Guided Form Assistant (Frontend MVP)

A responsive React + TypeScript Vite frontend prototype with localized interface and question prompts in English, Hindi, and Punjabi.

## Run
```bash
npm install
npm run dev
```

## Build check
```bash
npm run build
```

## Features
- Actual language selector (English `en-IN`, Hindi `hi-IN`, Punjabi `pa-IN`) with localized dashboard copy, templates, form questions, and voice locale.
- Browser speech synthesis for reading prompts.
- Browser SpeechRecognition / webkitSpeechRecognition for speech input where supported.
- Typed-answer fallback, required-field checks, basic email and phone validation.
- Multi-step scholarship, student registration, and certificate demo flows; review/edit answers; localStorage demo completion.
- Responsive layout and accessible labels on icon buttons.

## Notes
SpeechRecognition is not supported consistently by all browsers and often requires network access. Use Chrome/Edge and allow microphone access; text entry remains available. This is a frontend demo only: submission is simulated and no backend/API is connected. Avoid real sensitive data in demos.
