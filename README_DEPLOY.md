# ESNEX Learning Platform — Deployment Notes

The application consists of a React/Vite frontend and an Express/Node backend. The repository does not contain a Netlify Functions wrapper for the Express app, so the recommended split deployment is:

- Frontend: Netlify (`https://esnexlearning.netlify.app`)
- Backend: Render (`https://esnex-learning-platform.onrender.com`)
- Database: MongoDB Atlas or another persistent MongoDB provider

The backend root (`/`) and `/health` are API status endpoints. The frontend is served by Netlify; the Render service does not serve the frontend build.

## Backend service

Use `BACKEND` as the Render root directory.

- Build command: `npm install`
- Start command: `npm start`
- Runtime: Node.js 22 LTS (Node 20.19+ supported)

Set these variables in the Render service's environment settings:

- `NODE_ENV=production`
- `PORT` is supplied by Render; do not hardcode a production port
- `MONGO_URI` or `MONGODB_URI` with the production MongoDB connection string
- `JWT_SECRET` as a strong random secret
- `FRONTEND_URL=https://esnexlearning.netlify.app`
- `CORS_ORIGINS=https://esnexlearning.netlify.app` (comma-separated for additional exact origins)
- `GOOGLE_CLIENT_ID` if Google Sign-In is enabled; use the same Web Client ID as `VITE_GOOGLE_CLIENT_ID` in Netlify

The backend allows the exact Netlify origin by default and also reads `FRONTEND_URL` and `CORS_ORIGINS`. It accepts bearer-token requests without cookies, so credentialed CORS is disabled. Localhost origins are accepted only outside production.

Do not enable `USE_MOCK_DB` in production. The service intentionally fails to start if persistent MongoDB is unavailable.

### Optional backend integrations

Configure only the services you use. Never put these server-side credentials in Netlify variables or frontend code.

- Email/password reset: `EMAIL_HOST`, `EMAIL_PORT` (defaults to `587`), `EMAIL_USER`, `EMAIL_PASS`, and optionally `EMAIL_FROM`.
- Modem Pay: `MODEM_PAY_API_KEY`, optionally `MODEM_PAY_API_URL` (defaults to `https://api.modempay.com`), `MODEM_PAY_SANDBOX`, `MODEM_PAY_RETURN_URL`, `MODEM_PAY_CANCEL_URL`, `MODEM_PAY_WEBHOOK_URL`, and `MODEM_PAY_WEBHOOK_SECRET`.
- Paystack: `PAYSTACK_*` values are currently only declared as constants and are not used by an active payment handler; configuring them does not enable Paystack checkout.
- Wave: `WAVE_API_KEY`, optionally `WAVE_API_URL` (defaults to `https://api.wave.co/charges`) and `WAVE_WEBHOOK_SECRET`.
- AI services: configure `AI_PROVIDER` and the selected provider key (`GEMINI_API_KEY` or `GOOGLE_API_KEY`, or `OPENAI_API_KEY`). `GEMINI_MODEL`, `OPENAI_MODEL`, and `OPENAI_EMBEDDING_MODEL` are optional model selections.
- Optional bootstrap administrator: set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 12 characters), and optionally `ADMIN_NAME` before the first start. Do not use a student or shared password.

For Modem Pay live checkout, use provider-generated public HTTPS return, cancel, and webhook URLs. Set the webhook secret only after registering the webhook with the provider.

## Frontend on Netlify

- Base directory: repository root
- Build command: `npm run build`
- Publish directory: `FRONTEND/esnex-frontend/dist`
- Set `VITE_API_URL=https://esnex-learning-platform.onrender.com`
- Set `VITE_GOOGLE_CLIENT_ID` to your Google OAuth Web Client ID if Google Sign-In is enabled

The frontend's single Axios client appends `/api` to `VITE_API_URL` when it is not already present. The resulting API base is `https://esnex-learning-platform.onrender.com/api`, so existing paths such as `/auth/login` resolve to `/api/auth/login` without a duplicate prefix. In production, a missing, relative, or non-HTTPS `VITE_API_URL` falls back to the Render API above; in local development it defaults to `/api`, which Vite proxies to `http://127.0.0.1:5001`.

Vite embeds `VITE_*` variables during the build. After changing either frontend variable in Netlify, trigger a new deploy. The `netlify.toml` provides an SPA fallback only; it does not proxy API calls to Render.

## Google OAuth configuration

In Google Cloud Console, create or use an OAuth 2.0 Client ID of type **Web application**:

- Authorized JavaScript origin: `https://esnexlearning.netlify.app`
- For local development, also add `http://localhost:3000` if needed.
- Authorized redirect URI: none is used by the current flow. Google Identity Services renders its button and returns an ID credential through its JavaScript callback; the frontend posts that credential to `https://esnex-learning-platform.onrender.com/api/auth/google`. That backend API endpoint is not an OAuth redirect URI.

Set the public Web Client ID in both Netlify (`VITE_GOOGLE_CLIENT_ID`) and Render (`GOOGLE_CLIENT_ID`). Do not create or expose a Google Client Secret for this frontend flow. The backend verifies the ID token against the configured audience before issuing the ESNEX JWT.

## Authentication and database behavior

The frontend stores the ESNEX JWT and profile in browser storage and sends the token in an `Authorization: Bearer` header. The backend verifies the JWT using `JWT_SECRET`; the current login tokens expire after 30 minutes. A refresh reloads the stored session while the token remains valid; there is no separate refresh-token endpoint in the current flow. Logout clears browser-stored auth data. Password authentication hashes passwords on the backend, while Google login verifies Google's signed ID credential before issuing the ESNEX JWT.

Production mode requires MongoDB persistence. Verify Render's `/health` response reports `databaseMode: "mongo"` before using production data.

## Modem Pay webhooks

Register the actual deployed backend callback URL, normally:

`https://YOUR-RENDER-SERVICE.onrender.com/api/payments/webhook`

Use the exact route verified in `BACKEND/routes/paymentRoutes.js`. Store the generated webhook secret only in the backend host's environment settings. Test real provider-generated webhooks before accepting live payments.

## General

- Keep secrets out of GitHub and frontend variables.
- Use persistent MongoDB storage for production; the JSON-based mock store is only for local development/test use.
- Verify the deployed `/health` endpoint and perform the real payment/access acceptance tests before launch.

## Deployment sequence

1. Make the code/configuration changes and run `npm run build` from the repository root.
2. Run the relevant backend tests and syntax checks.
3. Review the Git diff and ensure no `.env` files, keys, or private data are included.
4. Commit and push the changes to the configured GitHub branch.
5. Trigger/review the Netlify deploy. Confirm the production `VITE_*` values are set before the build.
6. Deploy to Render only when backend files changed; set backend environment variables in the Render dashboard.
7. Check `https://esnex-learning-platform.onrender.com/health`, then test login, Google Sign-In (if configured), courses, enrollment, and payment flows on the live site.

Frontend-only changes require a Netlify build/deploy. Backend CORS changes require a Render deploy before they take effect.
