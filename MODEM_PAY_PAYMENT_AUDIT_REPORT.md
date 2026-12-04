# Modem Pay Payment Audit

## Summary

The payment path now treats the backend as the pricing and verification authority. Global assessments have a fixed **D10 GMD fee for 30 days**, regardless of legacy `price: 0` or `isFree` fields. Course purchases continue to use their stored course price and the existing 1% transaction fee; the global assessment fee is not applied to courses.

The earlier generic checkout 500 was not reproduced in the provider sandbox. Minimal and documented checkout requests succeeded during the prior sandbox checks, and the documented verification endpoint returned HTTP 200 with a pending `requires_payment_method` status. No payment was completed and no money moved. This does not prove that the full application checkout flow is working.

## Changes made

- Added shared backend and frontend pricing rules for global assessments. The global list, assessment screen, payment page, assessment card, access modal, and admin editor now display the fixed D10/30-day policy.
- Enforced global assessment pricing and payment requirements in payment initiation, assessment enrollment, assessment-start handlers, and access middleware. Legacy free enrollments no longer grant global assessment access.
- The backend calculates the checkout amount from the product record. A submitted client amount is only checked for consistency; it is not used as the stored or charged amount.
- Kept course prices separate. Course payment amounts continue to use the course's database price plus the existing fee calculation.
- Tightened access checks so a linked payment must be completed, verified, from Modem Pay, and match the student and product. The payment-status endpoint now checks enrollment ownership.
- Removed the ordinary `Admin Granted` verification path. An admin action or client-supplied status can no longer mark a payment complete.
- Captured the exact raw webhook bytes and verify the Modem Pay HMAC-SHA512 signature against those bytes. Success webhooks also require a matching ESNEX order and a successful server-side provider verification before access is provisioned. Duplicate events are ignored; failure, cancellation, and refund events are handled without granting access.
- Persisted the provider intent secret and checkout URL in fields excluded from normal payment queries and responses. Verification uses the documented `/v1/payments/verify?intent_secret=...` endpoint; the secret is not returned in payment API responses or metadata.
- Added local course/assessment IDs to enrollment records to map JSON-backed content to the Mongo-backed payment records.
- Provider failure logs now contain only sanitized status/type diagnostics, not provider response bodies or credentials.

## Validation

Passed:

- Backend `node --check` on the changed controllers, middleware, models, server, and utilities.
- `BACKEND/tests/stage1_payment_access_test.js`: fixed D10 pricing, course price separation, exact raw-body signature verification, prevention of legacy-free access, prevention of cross-student payment reuse, and verified course access.
- `BACKEND/tests/modemPayUrls.test.js`: 15 assertions.
- Frontend ESLint on changed files: 0 errors; 24 warnings were reported, including existing unused variables.
- Frontend production build completed successfully.

Backend ESLint could not run because the installed ESLint 9 expects an `eslint.config.*` file, which this backend does not provide.

## Not yet verified

- No full sandbox checkout was completed after these changes.
- No signed webhook was delivered to this backend, and enrollment activation from a real provider payment has not been demonstrated.
- The Modem Pay CLI was not logged in. The webhook secret in the local configuration was still a placeholder during the audit.
- `MONGO_URI` is unset in the inspected environment, so Mongo-backed schema behavior and any existing production enrollment records were not exercised. New records include local content IDs; existing records may need a targeted backfill before relying on those mappings.
- The original generic 500 remains unexplained: direct provider API checks succeeded, but the prior application-specific failure could not be reproduced with its original inputs.

## Sandbox completion checklist

1. Keep test mode enabled and use a valid Modem Pay **test** API key in `BACKEND/.env`. Do not send keys or webhook secrets in chat or commit them.
2. Log in to the Modem Pay CLI in a local terminal and start a listener forwarding to `http://localhost:5001/api/payments/webhook`. The CLI's `--print-secret` output is sensitive; copy it directly into `MODEM_PAY_WEBHOOK_SECRET` in the local backend environment and do not share it.
3. Restart the backend and frontend, log in as a student, and initiate a global assessment checkout. The order should be D10 GMD, with no additional assessment processing fee.
4. Complete the provider's sandbox payment. Confirm that the return page reports success only after backend verification, the payment record is `completed`/`verified`, exactly one 30-day assessment enrollment is active, and the signed webhook is accepted.
5. Repeat with an incomplete or failed checkout and confirm no enrollment or access is granted. Confirm a repeated success webhook does not create another enrollment.

For live payments, configure public HTTPS return, cancel, and webhook URLs, use a live API key and live webhook secret, and test separately. Do not treat sandbox verification as live readiness.
