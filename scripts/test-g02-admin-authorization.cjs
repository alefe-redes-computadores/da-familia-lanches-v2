'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadTs } = require('./lib/ts-module-loader.cjs');

const auth = loadTs('src/lib/adminAuthorization.ts');
const read = (p) => fs.readFileSync(p, 'utf8');

// 1. Proprietário principal canônico
assert.equal(auth.OWNER_ADMIN_EMAIL, 'alefejohsefe@gmail.com');
assert.equal(auth.isOwnerAdminEmail('alefejohsefe@gmail.com'), true);
assert.equal(auth.isOwnerAdminEmail('ALEFEJOHSEFE@GMAIL.COM'), true);
assert.equal(auth.isOwnerAdminEmail('  alefejohsefe@gmail.com  '), true);

// 2. Contas legadas preservadas até confirmação expressa do proprietário, mas NÃO são owner
for (const legacy of auth.LEGACY_ADMIN_EMAILS) {
  assert.equal(auth.isOwnerAdminEmail(legacy), false, `${legacy} não deve ser owner`);
  assert.equal(auth.isAdminEmail(legacy), true, `${legacy} preservada até confirmação`);
  assert.equal(auth.isAdminEmail(legacy.toUpperCase()), true, `${legacy} case-insensitive`);
}

// 3. Identidades não autorizadas negadas
for (const bad of ['', null, undefined, 'invasor@gmail.com', 'alefejohsefe@gmail.com.evil.com', 'not-an-email']) {
  assert.equal(auth.isOwnerAdminEmail(bad), false);
  assert.equal(auth.isAdminEmail(bad), false);
}

// 4. Código do painel e API de avaliações sem listas duplicadas hardcoded
const adminPage = read('src/app/admin/page.tsx');
const feedbackRoute = read('src/app/api/experience-feedback/route.ts');
assert.match(adminPage, /import \{ ADMIN_EMAILS, isAdminEmail \} from "@\/lib\/adminAuthorization"/, 'admin/page.tsx usa fonte canônica');
assert.match(adminPage, /isAdminEmail\(currentUser\.email\)/, 'admin/page.tsx usa isAdminEmail');
assert.match(feedbackRoute, /import \{isAdminEmail\} from "@\/lib\/adminAuthorization"/, 'experience-feedback usa fonte canônica');
assert.match(feedbackRoute, /u\.email_verified!==true\|\|!isAdminEmail\(u\.email\)/, 'experience-feedback exige email_verified e isAdminEmail');

for (const legacy of auth.LEGACY_ADMIN_EMAILS) {
  assert.equal(adminPage.includes(legacy), false, `admin/page.tsx não duplica ${legacy}`);
  assert.equal(feedbackRoute.includes(legacy), false, `experience-feedback não duplica ${legacy}`);
}

// 5. Regras atuais preservam R16-S01 intacto
const rules = read('firestore.rules');
assert.match(rules, /R16-S01:/, 'R16-S01 preservado em firestore.rules');
assert.match(rules, /affectedKeys\(\)\.hasAny\(\['acceptedAt', 'acceptedWithGaps', 'stageConfirmedGaps'\]\)/, 'R16-S01 campos protegidos');

console.log('G02 OK: autoridade administrativa centralizada, proprietário confirmado, legadas isoladas até revogação expressa e R16-S01 preservado.');
