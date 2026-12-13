# INED Buddy

INED Buddy is a French-first AI study assistant for first-year students in the Management digital des organisations (MDO) program at INED. It helps students understand course concepts and organize revision. The existing static frontend is served by a small Node.js development server; its AI endpoint runs server-side and reads provider credentials from `.env`.

## Run locally

Requirements: Node.js 20.6 or later.

1. Open a terminal in this project folder.
2. Confirm that `.env` defines `LLM_API_KEY`. Optional settings: `LLM_BASE_URL`, `LLM_MODEL`, and `LLM_VISION_MODEL` (an OpenAI-compatible vision model is required for image analysis).
3. Start the app:

   ```bash
   npm run dev
   ```

4. Open <http://127.0.0.1:3000>.

Do not open `index.html` directly with a `file://` URL. The browser cannot reach `/api/chat` that way. The app now shows this explanation in the chat if it detects a `file://` launch.

Stop the local server with Ctrl+C. It listens only on `127.0.0.1` and serves only the app page plus `/api/chat`; it does not expose `.env` or other project files.

## Deploy

The `api/chat.js` handler is a Vercel serverless function. In Vercel, set `LLM_API_KEY` as a server-side Environment Variable. Set `LLM_BASE_URL` and `LLM_MODEL` only when using a compatible OpenAI-style provider. For image understanding, set `LLM_VISION_MODEL` to a vision-capable model supported by that provider. Never add provider keys to frontend code or commit `.env`.

## Included features

- Academic dashboard with activity-derived counts
- AI tutor with six teaching styles, streamed responses, conversation history and search
- MDO 1re année reference library with semester 1 and 2 modules, documented instructors, and study planner
- Local flashcards and concept explanations through the tutor
- PDF text extraction with page labels; image, text and Markdown import; one-click summaries, revision sheets, quizzes and flashcard generation
- Page-specific PDF prompts, French/Darija terminology explanations, and guided analysis of a student's attempted answer
- AI-generated timed multiple-choice practice, with locally saved results
- Exam-date study plan generated from the student's chosen availability, saved as editable tasks, and missed sessions can be rescheduled before their saved deadline
- 25-minute focus sessions with 5-minute breaks, plus a weekly individual challenge with persistent XP and a badge
- Activity-based challenge XP and progress comparisons from entered results
- Local profile, light/dark preference, private community drafts and data export

## Current storage and limits

Student data is stored in the current browser's `localStorage`; there are no student accounts or shared database yet. Community drafts are private on that device. The server applies a best-effort in-memory limit of 30 requests per IP per hour; serverless instances may not share counters, so this is not an account-level quota. The MDO reference data in the app is based on the student-provided module list, the 2026-2027 S1 timetable and annual DUT 1 calendar, plus the 2025-2026 S2 timetable. S2 instructor assignments are labeled as prior-year references and are not confirmed for 2026-2027. The four-week MDO1 initiation internship and its 2027 defense year are student-provided planning information; exact dates are not available yet. The validation thresholds displayed in the app were provided by the student and should be checked against the official study regulations. PDF extraction reads the text layer only, up to 80 pages; scanned PDFs need OCR, which is not included. Image questions require `LLM_VISION_MODEL`. AI answers and generated questions should be checked against official course materials.
