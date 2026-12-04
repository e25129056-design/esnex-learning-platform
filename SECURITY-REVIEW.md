# ESNEX Security Remediation Report

Date: 2026-12-04

## Resolved Issues

### Password-reset PIN

- Replaced `Math.random()` PIN generation with `crypto.randomInt`.
- Added SHA-256 PIN hashing at rest.
- Added a 60-second reset request cooldown.
- Added a five-attempt invalid PIN limit.
- Invalidated PIN state after success or five failed attempts.

### Split persistence

- Removed the MongoDB `ALWAYS_LOCAL` exception for courses, assessments, and related records.
- Removed mock assessment/enrollment fallback and mock enrollment creation from the auth controller.
- Production and persistent modes no longer fall back to local JSON mock storage.
- Development may explicitly use mock storage only when `USE_MOCK_DB=true` and production/persistent mode is not enabled.
- No mock data or MongoDB records were migrated or deleted.

### Attempt deletion exposure

- Removed the `/api/assessments/debug/clear-my-inprogress` student route.
- Removed the `clearMyInProgress` controller implementation.
- Kept the administrative `/api/assessments/debug/clear-inprogress` route only outside production and protected by authentication plus `adminOnly`.
- Legitimate attempt creation, retrieval, saving, and submission routes remain unchanged.

## Files Changed

- `BACKEND/utils/resetPin.js`
- `BACKEND/controllers/authController.js`
- `BACKEND/models/user.js`
- `BACKEND/config/adapter.js`
- `BACKEND/routes/assessmentRoutes.js`
- `BACKEND/controllers/assessmentController.js`
- `BACKEND/tests/reset_pin.test.js`
- `BACKEND/tests/persistence_consistency.test.js`
- `SECURITY-REVIEW.md`

## Verification

Passed:

- 7 persistence and password-security tests.
- 4 assessment-attempt and WASSCE authorization tests.
- Syntax checks for database adapter, database configuration, auth controller, assessment controller, routes, and security test files.
- Production-with-mock-config test confirmed missing MongoDB configuration rejects startup instead of selecting mock persistence.
- Development mock adapter test confirmed all key model adapters resolve consistently.
- Route/static tests confirmed the student deletion endpoint and controller are absent.

## Remaining Risks

- MongoDB credentials and live persistent database availability must be confirmed for production deployments.
- Modem Pay live webhook credentials and provider-side verification remain deployment-dependent and were not modified.
- Public debug/provider diagnostic routes outside the scope of this remediation should be reviewed before public release.
- Existing mock JSON data remains in `BACKEND/collections`; no migration or destructive synchronization was performed.
- Live end-to-end payment and MongoDB tests require production/staging credentials and were not fabricated or run against live records.
