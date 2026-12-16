# Academic Ledger

A small browser-only marks tracker. Create an exam such as Unit 1, enter one shared maximum mark, and record each subject's obtained marks. Subjects saved in earlier exams appear automatically in the next assessment. Increase the subject count to add new subjects.

The planner can read a timetable or marks photo in the browser, let you review the recognized text, prefill a marks assessment, and remind you about upcoming dates.

## Run locally

Run npm install, then npm run dev. Create a production build with npm run build and serve it with npm run preview.

## Browser checks

Install the Playwright browser once with `npx playwright install chromium`. Run automated browser checks with `npm run test:e2e`; use `npm run test:e2e:headed` to watch Chromium exercise the app. Desktop, tablet, and phone screenshots are saved under `test-results/`.

## Calculations

- Subject percentage: obtained marks divided by the assessment's shared maximum, times 100.
- Exam and overall percentage: total obtained marks divided by total maximum marks, times 100.
- CGPA estimate: percentage divided by 10 on a 10-point scale.

CGPA rules vary by institution. This is an estimate, not an official conversion. Each new assessment uses one maximum mark value for all its subjects.

## Data and privacy

Exam records and timetable reminders are stored in this browser's LocalStorage. Photos are processed in the browser and are not uploaded; the English OCR model is downloaded from the Tesseract.js distribution the first time scanning is used. The app has no account, backend, or cloud sync. Existing Academic Ledger v1 records are copied into the new format when the first new assessment is saved; the original v1 data is left intact.

Daily reminders appear while the app is open. Optional system alerts require browser permission and a secure site (HTTPS); they cannot be guaranteed while the app is closed. Past timetable entries stop appearing in the upcoming list.

## Status

Run `npm run build` to verify the production build and `npm run test:e2e` for automated browser checks. Before release, also review keyboard access, screen-reader labels, and the layout on desktop, tablet, and phone screens.
