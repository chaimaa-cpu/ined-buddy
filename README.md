# INED Buddy

INED Buddy is a French-first AI study assistant for first-year students in the Management digital des organisations (MDO) program at INED. It helps students understand course concepts and organize revision. The existing static frontend is served by a small Node.js development server; its AI endpoint runs server-side and reads provider credentials from `.env`.

## Run locally

Requirements: Node.js 20.6 or later.

1. Open a terminal in this project folder.
2. Confirm that `.env` defines `LLM_API_KEY`. Optional settings: `LLM_BASE_URL` and `LLM_MODEL`.
3. Start the app:

   ```bash
   npm run dev
   ```

4. Open <http://127.0.0.1:3000>.

Do not open `index.html` directly with a `file://` URL. The browser cannot reach `/api/chat` that way. The app now shows this explanation in the chat if it detects a `file://` launch.

Stop the local server with Ctrl+C. It listens only on `127.0.0.1` and serves only the app page plus `/api/chat`; it does not expose `.env` or other project files.

## Deploy

The `api/chat.js` handler is a Vercel serverless function. In Vercel, set `LLM_API_KEY` as a server-side Environment Variable. Set `LLM_BASE_URL` and `LLM_MODEL` only when using a compatible OpenAI-style provider. Never add provider keys to frontend code or commit `.env`.

## Included features

- Academic dashboard with activity-derived counts
- AI tutor with five teaching styles, conversation history and search
- User-configured course list and study planner
- Local flashcards and concept explanations through the tutor
- Text/Markdown document import and document questions
- AI-generated timed multiple-choice practice, with locally saved results
- Activity-based challenge XP and progress comparisons from entered results
- Local profile, light/dark preference, private community drafts and data export

## Current storage and limits

Student data is stored in the current browser's `localStorage`; there are no student accounts or shared database yet. Community drafts are private on that device. Course names and official academic dates are intentionally not prefilled as verified facts. This version accepts `.txt` and `.md` study files; it does not extract PDF content. AI answers and generated questions should be checked against official course materials.
