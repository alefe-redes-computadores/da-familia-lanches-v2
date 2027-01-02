// "Nova campanha" nasce em branco (não copia outra data), passa na validação e abre o editor.
const fs = require("fs"), assert = require("assert/strict"), ts = require("typescript"), path = require("path");
const admin = fs.readFileSync("src/components/admin/VisualCampaignsAdmin.tsx", "utf8");
const line = (start) => admin.split("\n").find((l) => l.startsWith(start));
const lib = { exports: {} };
require.extensions[".ts"] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, "utf8"), { compilerOptions: { module: 1, target: 9 } }).outputText, f);
const V = require(path.resolve("src/lib/visualCampaigns.ts"));
const js = ts.transpileModule(`${line("const cloneCampaign=")}\n${line("const newCampaign=")}\nlib.exports=newCampaign;`, { compilerOptions: { module: 1, target: 9 } }).outputText;
new Function("lib", "DEFAULT_VISUAL_CAMPAIGNS", "brazilDate", js)(lib, V.DEFAULT_VISUAL_CAMPAIGNS, V.brazilDate);
const fresh = V.normalizeVisualCampaign(lib.exports(Date.now()));
assert.equal(fresh.name, "Nova campanha");
assert.equal(fresh.status, "draft");
assert(!/black friday|c[óo]pia/i.test(JSON.stringify(fresh)), "nada herdado de outra campanha");
assert(fresh.endsOn >= fresh.startsOn && fresh.startsOn === V.brazilDate(), "começa hoje");
assert(admin.includes('id="campaign-editor"') && /const add=\(\)=>\{[^\n]*showEditor\(\)/.test(admin), "o editor vem para a tela");
console.log("ok campanha-nova");
