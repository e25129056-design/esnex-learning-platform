require('dotenv').config({ path: require('node:path').resolve(__dirname, '.env') });
const jwt = require('jsonwebtoken');

const secret = String(process.env.JWT_SECRET || '').trim();
const userId = String(process.env.ESNEX_TEST_USER_ID || '').trim();
const email = String(process.env.ESNEX_TEST_USER_EMAIL || '').trim();
const role = String(process.env.ESNEX_TEST_ROLE || 'student').trim().toLowerCase();

if (!secret || secret.length < 32) {
  console.error('JWT_SECRET is missing or too short. Set it in BACKEND/.env first; this script never uses a fallback secret.');
  process.exit(2);
}
if (!userId || !email) {
  console.error('Set ESNEX_TEST_USER_ID and ESNEX_TEST_USER_EMAIL for an existing local test user before generating a token.');
  process.exit(2);
}
if (!['student', 'lecturer', 'admin', 'super-admin'].includes(role)) {
  console.error('ESNEX_TEST_ROLE must be student, lecturer, admin, or super-admin.');
  process.exit(2);
}
if (['admin', 'super-admin'].includes(role) && process.env.ALLOW_LOCAL_ADMIN_TEST_TOKEN !== 'true') {
  console.error('Admin test tokens are disabled by default. Set ALLOW_LOCAL_ADMIN_TEST_TOKEN=true only in an isolated local development environment.');
  process.exit(2);
}
if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to generate a diagnostic token in production.');
  process.exit(2);
}

const token = jwt.sign({ id: userId, email, role }, secret, { expiresIn: '30m' });
console.log('Local diagnostic token created (expires in 30 minutes). Keep it private; do not commit it.');
console.log(token);
