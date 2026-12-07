# Suits × AI frontend

React + Vite client. Run `npm run dev` from this directory; Vite forwards `/api` requests to the FastAPI service on `127.0.0.1:8000`.

## Code map

- `src/App.jsx` — authentication gate and app-level page routing.
- `src/auth/` — cookie-backed API client and signed-in user state.
- `src/pages/` — login, first-login password change, workspace, and lawyer access screens.
- `src/components/` — shared presentational components such as icons.
- `src/data/` — fictional display fixtures. Replace these with authorized API responses when case routes are built.
- `src/styles/` — styles separated by page area; `src/index.css` contains global tokens and resets.

Authentication talks to the backend. The workspace's case list, file metadata, and chat text are still demo/local state; no case data is saved to the API yet.
