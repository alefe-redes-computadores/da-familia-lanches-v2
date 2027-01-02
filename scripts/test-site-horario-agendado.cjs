// O horário do Entregas chega em UTC; o cliente precisa ler o horário da loja.
const fs=require('fs'),assert=require('assert'),ts=require('typescript');
const src=fs.readFileSync('src/lib/orderScheduling.ts','utf8');
const body=src.slice(src.indexOf('export function scheduleHumanLabel'));
const code=ts.transpileModule(body.slice(0,body.indexOf('\n}')+2),{compilerOptions:{module:1,target:7}}).outputText;
const m={exports:{}};new Function('exports',code)(m.exports);
const f=m.exports.scheduleHumanLabel;
assert.equal(f('2026-12-24T19:00:00-03:00'),'24/12 às 19:00');
assert.equal(f('2026-12-24T22:00:00.000Z'),'24/12 às 19:00');
assert.equal(f('2026-12-25T01:30:00Z'),'24/12 às 22:30');
assert.equal(f('a combinar'),'a combinar');
console.log('HORARIO_AGENDADO_OK');
