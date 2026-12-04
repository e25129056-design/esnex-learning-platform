# ESNEX Technologies Learning Platform

A full-stack learning platform with a React/Vite frontend and a Node.js/Express backend.

## Run locally in VS Code

### Requirements

- Node.js 22 LTS (Node 20.19+ is also supported by the package engine declaration)
- npm
- VS Code
- Internet access for the first dependency installation

MongoDB is **not required for an initial local UI/test run**. The setup script selects the included file-backed development data by default. Use a persistent MongoDB database for shared testing or deployment.

### 1. Open the correct folder

In VS Code, open the extracted `esnex` project root—the folder containing this `README.md`, `BACKEND`, and `FRONTEND`.

### 2. Create local environment files

In the VS Code terminal, run:

```bash
npm run setup:local
```

This creates `BACKEND/.env` and `FRONTEND/esnex-frontend/.env` only when missing, generates a strong local `JWT_SECRET`, and preserves existing non-placeholder values. The generated `.env` files are ignored by Git.

For local development, `BACKEND/.env` uses `USE_MOCK_DB=true`; data is stored in the JSON files under `BACKEND/collections`. This local file-backed mode is for development only, not a production deployment.

### 3. Install dependencies

```bash
npm install
```

The root `postinstall` installs the backend and frontend packages as well. If you prefer to run them separately:

```bash
cd BACKEND
npm install
cd ../FRONTEND/esnex-frontend
npm install
cd ../..
```

If installation fails with DNS/network errors, resolve the local network or npm registry connection and retry. Do not delete the lockfiles.

### 4. Start the frontend and backend

From the project root:

```bash
npm run dev
```

You can also use the included VS Code tasks: open **Terminal → Run Task** (or run **Tasks: Run Task** from the Command Palette) and choose an `ESNEX: ...` task. The tasks file is at `.vscode/tasks.json`.

This starts both services in separate terminal processes.

- Frontend: <http://localhost:3000>
- Backend health: <http://localhost:5001/health>
- Backend root: <http://localhost:5001/>

The frontend uses Vite's development proxy for `/api` and `/uploads`, targeting `http://127.0.0.1:5001`. Keep these ports consistent, or update `API_PORT` and `VITE_DEV_API_PROXY_TARGET` together.

To start only one service:

```bash
npm run dev:backend
npm run dev:frontend
```

Stop a service with `Ctrl+C` in its terminal.

### 5. Optional service configuration

Edit `BACKEND/.env` and restart the backend after changing environment variables.

**Google Sign-In**

- Set `GOOGLE_CLIENT_ID` in `BACKEND/.env`.
- Set the same Web Client ID as `VITE_GOOGLE_CLIENT_ID` in `FRONTEND/esnex-frontend/.env`.
- In Google Auth Platform, authorize the JavaScript origin `http://localhost:3000` for local development. The Vite app in this project runs on port 3000 (not 5173).

**AI Learning Assistant and AI marking**

Configure a real provider key in `BACKEND/.env`, e.g. `GEMINI_API_KEY` or `OPENAI_API_KEY`, and set the matching provider/model variables if needed. Without a provider key, the UI can load but real AI replies/marking cannot be expected to work.

**Modem Pay**

Set `MODEM_PAY_API_KEY` and use `MODEM_PAY_SANDBOX=true` for sandbox testing. In sandbox mode, the return/cancel URLs can resolve to the configured local frontend (`http://localhost:3000`) so the browser returns to the local VS Code app. A local machine cannot receive provider-originated webhooks; configure a public HTTPS `MODEM_PAY_WEBHOOK_URL` when testing real webhook delivery.

For live payments, the backend refuses checkout initiation unless return, cancel, and webhook URLs are valid public HTTPS URLs. Set these as complete URLs, for example `MODEM_PAY_RETURN_URL=https://YOUR-FRONTEND-DOMAIN/payment/return`, `MODEM_PAY_CANCEL_URL=https://YOUR-FRONTEND-DOMAIN/payment/return`, and `MODEM_PAY_WEBHOOK_URL=https://YOUR-BACKEND-DOMAIN/api/payments/webhook`. Configure `MODEM_PAY_WEBHOOK_SECRET` only with the actual secret issued by the Modem Pay merchant dashboard. Do not use a placeholder as a live webhook secret.

**Persistent MongoDB for shared testing**

1. Set `USE_MOCK_DB=false` in `BACKEND/.env`.
2. Set `MONGO_URI` (or `MONGODB_URI`) to your actual MongoDB connection string.
3. Confirm the database's network access allows your development machine.
4. Restart the backend and open `/health`; the reported `databaseMode` should be `mongo`.

If MongoDB is selected and later disconnects, the backend does not silently switch to local JSON data. It keeps MongoDB selected and retries the connection, preventing edits from appearing to revert because the app changed data sources.

For a production deployment, set `NODE_ENV=production`, configure a persistent `MONGO_URI`/`MONGODB_URI`, and do not enable `USE_MOCK_DB`. The backend intentionally fails to start if a persistent database is required but unavailable.

### 6. Bootstrap admin account

The backend no longer creates hard-coded default administrator or student accounts at startup. To create a designated bootstrap administrator, set these values in `BACKEND/.env` before starting the backend for the first time:

```env
ADMIN_EMAIL=your-admin-email@example.com
ADMIN_NAME=Your Admin Name
ADMIN_PASSWORD=use-a-unique-password-at-least-12-characters-long
```

The configured email is assigned the admin role only as an explicit server-side bootstrap setting. Existing accounts' passwords are not reset on every restart. If the email already exists, use its current password or the application's password-reset process.

If the included development data already contains your admin account, you may continue using that existing account. Do not use development data or known demo credentials on a publicly accessible deployment.

### 7. Tests and checks

The following scripts are available:

```bash
npm run test:cms-persistence
npm run test:payment-regression
npm run test:payment-urls
npm run test:acceptance-audit
npm run test:wassce
npm run health:local
npm run build
npm run lint
```

The CMS persistence test writes test homepage content to the local JSON store and currently restores example content at the end. Back up `BACKEND/collections/homepage.json` before running it if that file contains custom local homepage settings.

Some payment tests use mocked provider responses or require configured test credentials. Passing an automated test is not the same as proving a real Modem Pay sandbox transaction or webhook delivery. Never report real-provider verification unless it was actually completed.

## WASSCE Mathematics Question Bank

The WASSCE Mathematics papers are JSON source files under `BACKEND/questions/mathematics/`; diagrams are served publicly from `/questions/mathematics/images/` with one-day caching. The existing generic `Question` records are not used for these papers.

Run the importer with the path to the extracted source folder:

```bash
npm run import:wassce-maths -- "<extracted-folder>" --dry-run
npm run import:wassce-maths -- "<extracted-folder>"
```

The importer reports question-level validation issues and continues importing other questions and years. A nonzero exit status means source warnings were found; it does not mean later years were skipped. Existing imported files are preserved on reruns. Add `--force` only when intentionally replacing those files.

Student endpoints are available at `/api/questions/mathematics/years`, `/api/questions/mathematics/objectives?year=2019`, and `/api/questions/mathematics/theories?year=2019`. Lists support `page`, `limit` (maximum 100), and `random=true`. Student question payloads omit answers and review metadata; objective answers are returned from `/objectives/:year/:number/check-answer` after an answer is posted, and theory solutions from `/theories/:year/:number/solution`. Questions marked `needs_review` are hidden until an admin clears the flag. Admins can inspect them at `/api/admin/questions/mathematics/review`.

## Configuration and security notes

- Never commit `.env` files, private API keys, JWT secrets, payment secrets, or database credentials.
- Local JSON database records (`BACKEND/collections` and `BACKEND/data`) and runtime uploads (`BACKEND/uploads`) are intentionally excluded from Git because they may contain personal or private data. They are not migrated or removed by the repository setup.
- Use environment variables for Gemini/OpenAI/Modem Pay credentials. The app no longer reads a bundled `.platform_key` or other hidden credential file.
- `VITE_*` variables are included in the public frontend build. Use them only for public frontend configuration such as the Google Web Client ID and backend API URL—not backend secrets.
- `VITE_API_URL=/api` is correct for local Vite proxy development. For Netlify + Render deployment, set the Netlify build environment variable to `https://YOUR-RENDER-SERVICE.onrender.com/api` and set the corresponding production frontend origin in the backend's `FRONTEND_URL` / `CORS_ORIGINS`.
- The health endpoint reports database mode without returning credentials.

## Project layout

```text
BACKEND/                       Express API, services, models and routes
FRONTEND/esnex-frontend/       React/Vite application
BACKEND/collections/           File-backed development data
BACKEND/questions/             Assessment question data (where present)
```
