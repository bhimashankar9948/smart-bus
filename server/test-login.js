const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const body = JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
async function t(url) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    const x = await r.text();
    console.log(url, '->', r.status, x.includes('"role":"ADMIN"') ? 'login OK, role ADMIN' : x.slice(0, 80));
  } catch (e) {
    console.log(url, '-> not reachable:', e.cause && e.cause.code ? e.cause.code : e.message);
  }
}
(async () => {
  await t('http://127.0.0.1:5000/api/auth/login');
  await t('http://localhost:5173/api/auth/login');
})();