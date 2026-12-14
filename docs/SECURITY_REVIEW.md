# Security review

Reviewed: 2026-10-24

## Checks performed

- `npm audit --audit-level=moderate`: zero known vulnerabilities reported.
- `npm ls --all`: required dependencies are installed; the listed unmet dependencies are optional.
- Source scan for unsafe HTML injection, dynamic code execution, remote requests, and embedded credentials: no matches in application source.
- `npm run build`: production build succeeds.

## Findings and scope

The app is a browser-only React application with no backend or authentication. Exam records and timetable entries are stored in browser LocalStorage. Photo OCR runs in the browser with Tesseract.js; its English model is fetched from the package distribution on first use, but the selected photo is not uploaded. Optional system notifications require user permission. React renders user-provided strings as text, and no direct HTML injection APIs were found in the app source.

These checks cover dependencies and a source review. They do not constitute a penetration test or a review of hosting configuration, HTTP security headers, or browser behavior with adversarial LocalStorage contents.
