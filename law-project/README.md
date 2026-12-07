# Suits × AI frontend

React and Vite provide the interface. Run `npm run dev` here; Vite forwards `/api` calls to FastAPI at `127.0.0.1:8000`.

## Where to look

- `src/App.jsx` — signed-in page routing.
- `src/auth/AuthProvider.jsx` — calls login, signup, and logout routes.
- `src/auth/useAuth.js` — reads the current auth state in screens.
- `src/auth/api.js` — sends API requests with HttpOnly cookies.
- `src/pages/LoginPage.jsx` — account creation and login.
- `src/pages/WorkspacePage.jsx` — case search and creation.
- `src/pages/CaseWorkspace.jsx` — case context, private files, and AI chat.
- `src/data/casesRepository.js` — calls FastAPI for case data.
- `supabase/schema.sql` — database tables, private file bucket, and ownership policies.

The frontend never receives Supabase tokens or database credentials. FastAPI brokers requests and Supabase RLS limits each lawyer to their own cases and documents.
