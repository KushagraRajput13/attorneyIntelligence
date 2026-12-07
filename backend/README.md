# Backend

FastAPI keeps Supabase session tokens in `HttpOnly` cookies. It talks to Supabase Auth, Postgres REST, and private Storage using the signed-in lawyer's token, so Supabase row policies still check every data request. It never uses a service-role key.

## One-time setup

1. Create a Supabase project.
2. In Supabase **SQL Editor**, run [`../law-project/supabase/schema.sql`](../law-project/supabase/schema.sql). It creates owner-only case, document, and chat tables, a private file bucket, and row policies.
3. Add the settings from `backend/.env.example` to `backend/.env`. If `.env` already exists, merge the new lines; do not overwrite existing values. Fill in the project API URL and publishable key from Supabase's API settings. Do not use a service-role/secret key.
4. Install Python packages: `.venv\Scripts\python.exe -m pip install -r backend\requirements.txt` from the project root. Docling downloads local processing models on first use.
5. Create a Google AI Studio API key and set `GEMMA_API_KEY` in `backend/.env`. Keep it server-side; do not put it in a `VITE_` variable or frontend code. Set `GEMMA_MODEL` to a Gemma model enabled for your key (default: `gemma-4-26b-a4b-it`).

## Start the app

Open two terminals in the project root.

**Backend**

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --reload
```

**Frontend**

```powershell
cd law-project
npm run dev
```

Open the Vite URL, create an account, and confirm the email if confirmation is enabled in Supabase Auth. Create a case, save context, upload a PDF/DOCX/image, then ask Gemma a question. The first Docling conversion downloads model files and can take a while.

## Data and privacy

- Supabase Auth owns passwords and login identities. The browser receives only HttpOnly session cookies; the tokens are not available to frontend JavaScript.
- Case data and extracted text use Supabase Postgres REST with the lawyer's JWT. Row Level Security scopes each row to `auth.uid()`.
- Original files use a private Supabase Storage bucket with owner-folder policies. The API checks case ownership before upload, download, or delete.
- Docling processes files on this machine. Uploaded originals and extracted text are stored in Supabase. For each analysis, the backend sends case context, recent chat messages, and up to 55,000 characters of extracted document text to Google's Gemma API.
- Google's published pricing terms say Gemma API free-tier content may be used to improve Google products. Do not send confidential client matter data through the free tier. For real cases, use only a service tier approved by the firm after reviewing confidentiality, retention, and data-processing terms.
- Uploaded files are capped at 15 MB. Supported types are PDF, DOCX, PNG, and JPG.

The model is not a legal authority. The prompt asks it to distinguish allegations from facts and never invent citations, but that cannot guarantee zero hallucinations. This version has no verified legislation/case-law search; it explicitly tells the lawyer when authorities remain to be checked. OCR can miss image content, so image regions are marked for human review. Never rely on an analysis without reviewing the original file.

Before using live client matters, limit signups to approved lawyers, enable confirmed email and MFA, configure Supabase backups/retention/region, set `APP_ENV=production` and serve only over HTTPS, and review applicable confidentiality and data-location obligations. Supabase is hosted storage; private bucket policies are access control, not end-to-end encryption.
