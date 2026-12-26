"use strict";
// Motivo e previsão de volta de item pausado: validação, texto e rota só para o admin.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {pauseNote,pauseNoteLine}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/pauseNote.ts");
assert.equal(pauseNote({reason:"  ",returnOn:""}),null);
assert.equal(pauseNote({reason:"x",returnOn:"amanhã"}).returnOn,"");
assert.equal(pauseNote({reason:"a".repeat(300)}).reason.length,140);
assert.equal(pauseNoteLine({reason:"Acabou o pão",returnOn:"2026-12-24"},"2026-12-22"),"Volta 24/12 · Acabou o pão");
assert.equal(pauseNoteLine({reason:"",returnOn:"2026-12-20"},"2026-12-22"),"Volta era 20/12");
const route=fs.readFileSync("src/app/api/admin/pause-notes/route.ts","utf8");
assert.equal((route.match(/if \(!\(await admin\(request\)\)\) return unauthorized\(\);/g)||[]).length,2);
assert(route.includes("verifyIdToken(bearer, true)")&&route.includes("isAdminEmail("));
assert(!/admin_pause_notes/.test(fs.readFileSync("firestore.rules","utf8")),"sem acesso direto pelo navegador");
console.log("OK: motivo da pausa");
