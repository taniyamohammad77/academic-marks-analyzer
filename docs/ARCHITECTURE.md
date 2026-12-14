# Architecture

## Frontend

The app is a single React view built with Vite. Assessment entry, history, and subject comparisons stay together. Styling uses plain CSS.

## Record shape

Each exam stores an id, name, optional date, and subject rows. Each subject row stores its id, name, obtained marks, and the maximum applied to that assessment. Timetable entries are stored separately in LocalStorage with a title, date, optional time, and daily-reminder setting.

## Persistence

Exam data is saved under academic-ledger-exams-v2 and timetable entries under academic-ledger-timetable-v1 in LocalStorage. The previous academic-ledger-v1 value is read for migration and is never overwritten or deleted. Percentages and CGPA estimates are derived from marks. Photo OCR runs in the browser with Tesseract.js; the English recognition model is downloaded on first use, while the selected photo stays on-device.

## Assessment defaults

Known subjects are collected from saved exams by trimmed, case-insensitive name. A new assessment starts with every known subject. Its one maximum mark value is copied to each saved subject result.
