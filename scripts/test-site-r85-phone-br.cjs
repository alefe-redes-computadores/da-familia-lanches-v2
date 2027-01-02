require("./lib/feature-source.cjs");
/* R85 — regressão hermética de telefone brasileiro (sem Firebase/rede). */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

const helper = fs.readFileSync('src/lib/phoneBR.ts', 'utf8');
const transformed = ts.transpileModule(helper, {
  fileName: 'src/lib/phoneBR.ts',
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const moduleLocal = { exports: {} };
new Function('module', 'exports', transformed.outputText)(moduleLocal, moduleLocal.exports);
const { phoneLocalDigitsBR, phoneCanonicalE164BR } = moduleLocal.exports;
const cases = [
  ['(34) 99999-9275', '34999999275', 'nacional 11 digitos'],
  ['34 99999 9275', '34999999275', 'nacional simples'],
  ['+55 (34) 99999-9275', '34999999275', 'DDI +55 mais 11 digitos'],
  ['+55 34', '34', 'prefixo internacional parcial nao vira DDD 55'],
  ['+55', '', 'apenas o DDI nao conta como telefone'],
  ['5534999999275', '34999999275', 'DDI 55 nao prefixado'],
  ['+55 34 3499-9275', '3434999275', 'DDD e telefone com 8 digitos'],
  ['55 99999-0000', '55999990000', 'DDD legitimo 55 nao truncado'],
  ['+55 55 99999-0000', '55999990000', 'DDD legitimo 55 com DDI'],
  ['(34) 9999-9275', '3499999275', 'numero legado com 8 digitos'],
  ['(55) 99999-00001', '559999900001', 'DDD 55 nacional com excedente nao vira DDI'],
  ['', '', 'vazio permanece vazio'],
];
for (const [input, expected, name] of cases) {
  assert.equal(phoneLocalDigitsBR(input), expected, name);
}

for(const [raw,expected] of [
 ['+55 (34) 99999-9275','+5534999999275'],['55 99999-0000','+5555999990000'],
 ['5534999999275','+5534999999275'],['+1 555 999 0000',null],
 ['+55 34 99999 92756',null],['34 99999 92756',null],
 ['34 99999-9275 ramal 1',null],['(55) 99999-00001',null],['(55) 34999-92756',null],['00 99999-9275',null]
]) assert.equal(phoneCanonicalE164BR(raw),expected,raw);
assert.equal(phoneLocalDigitsBR('34 99999 92756').length,12,'não trunca telefone inválido');
const profile = fs.readFileSync('src/lib/userProfile.ts', 'utf8');
const checkout = fs.readFileSync('src/components/ui/CheckoutModal.tsx', 'utf8');
const readiness = fs.readFileSync('src/lib/checkoutReadiness.ts', 'utf8');
assert.match(profile, /return phoneLocalDigitsBR\(value\)/, 'perfil delega normalizacao');
assert.match(profile, /explicitInternational \?/, 'mascara preserva indicacao de DDI');
assert.match(checkout, /const phoneDigits = phoneDigitsBR\(userPhone\)/, 'checkout usa DDD local');
assert.match(checkout, /phoneE164: `\+55\$\{phoneDigits\}`/, 'checkout adiciona DDI exatamente uma vez');
assert.match(readiness, /const phoneDigits = phoneLocalDigitsBR\(input\.phone\)/, 'prontidao usa o mesmo padrao');
assert.doesNotMatch(helper, /\b(fetch|onSnapshot|setDoc|sendText|runTransaction)\s*\(/, 'normalizador puro');

console.log('R85 SITE TELEFONE: ' + cases.length + ' casos + 5 contratos OK. Nenhum pedido criado.');
