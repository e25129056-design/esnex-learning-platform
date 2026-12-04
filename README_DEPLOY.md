# ESNEX Learning Platform — Deployment Notes

The application consists of a React/Vite frontend and an Express/Node backend. The repository does not contain a Netlify Functions wrapper for the Express app, so the recommended split deployment is:

- Frontend: Netlify
- Backend: Render or another persistent Node.js host
- Database: MongoDB Atlas or another persistent MongoDB provider

## Backend service

Use `BACKEND` as the Render root directory.

- Build command: `npm install`
- Start command: `npm start`
- Runtime: Node.js 22 LTS (Node 20.19+ supported)

Set environment variables in the hosting dashboard. At minimum, configure:

- `NODE_ENV=production`
- `PORT` is supplied by Render; the backend reads it automatically
- `MONGO_URI` or `MONGODB_URI` with the production MongoDB connection string
- `JWT_SECRET` as a strong random secret
- `FRONTEND_URL` as the exact deployed frontend origin
- `CORS_ORIGINS` if additional frontend origins are required
- `MODEM_PAY_API_KEY` and `MODEM_PAY_SANDBOX` according to your provider environment
- `MODEM_PAY_RETURN_URL=https://YOUR-FRONTEND-DOMAIN/payment/return`
- `MODEM_PAY_CANCEL_URL=https://YOUR-FRONTEND-DOMAIN/payment/return`
- `MODEM_PAY_WEBHOOK_URL=https://YOUR-RENDER-SERVICE.onrender.com/api/payments/webhook`
- `MODEM_PAY_WEBHOOK_SECRET` only after creating the webhook in the Modem Pay merchant dashboard

Live checkout is intentionally blocked unless the return, cancel, and webhook URLs are configured as public HTTPS URLs. Sandbox checkout can use the local frontend return route, but inbound provider webhooks require a public HTTPS endpoint.
- `GEMINI_API_KEY` or `OPENAI_API_KEY` if real AI functionality is required
- `GOOGLE_CLIENT_ID` if Google Sign-In is enabled

Do not enable `USE_MOCK_DB` in production. The service intentionally fails to start if persistent MongoDB is unavailable.

## Frontend on Netlify

- Base directory: repository root
- Build command: `npm run build`
- Publish directory: `FRONTEND/esnex-frontend/dist`
- Set `VITE_API_URL=https://YOUR-RENDER-SERVICE.onrender.com/api`
- Set `VITE_GOOGLE_CLIENT_ID` if Google Sign-In is enabled

The `netlify.toml` provides an SPA fallback only. It does not route API requests to a missing Netlify Function; the frontend must be configured with the real backend URL.

## Modem Pay webhooks

Register the actual deployed backend callback URL, normally:

`https://YOUR-RENDER-SERVICE.onrender.com/api/payments/webhook`

Use the exact route verified in `BACKEND/routes/paymentRoutes.js`. Store the generated webhook secret only in the backend host's environment settings. Test real provider-generated webhooks before accepting live payments.

## General

- Keep secrets out of GitHub and frontend variables.
- Use persistent MongoDB storage for production; the JSON-based mock store is only for local development/test use.
- Verify the deployed `/health` endpoint and perform the real payment/access acceptance tests before launch.
