const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
(async () => {
  const p = new PrismaClient();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD || '';
  console.log('email in .env:', JSON.stringify(email));
  console.log('password length in .env:', pw.length);
  const admins = await p.user.findMany({ where: { role: 'ADMIN' }, select: { email: true } });
  console.log('admins in database:', JSON.stringify(admins.map((a) => a.email)));
  const u = await p.user.findUnique({ where: { email } });
  console.log(u ? 'account found, role=' + u.role + ', password matches=' + (await bcrypt.compare(pw, u.passwordHash)) : 'NO account with that email');
  await p.$disconnect();
})();