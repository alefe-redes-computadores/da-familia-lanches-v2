require("./lib/feature-source.cjs");
// Falhas achadas na conferência das pranchas: "o que eu pedi?" travado, "vou buscar" e "por pessoa".
const fs = require("fs"), assert = require("assert"), ts = require("typescript"), Module = require("module"), path = require("path");
const read = (file) => fs.readFileSync(file, "utf8");
const chat = read("src/components/layout/DFLAssistOffers.tsx");
assert.match(chat, /needsHistory = turns\.some\([^;]*kind === "details"/, "os detalhes dependem do histórico: ele precisa ser carregado");
assert.match(chat, /readBaoModeStatement\(value\)/); assert.match(chat, /isBaoPerPersonQuestion\(value\)/);
assert.match(read("src/components/ui/CheckoutModal.tsx"), /takePreferredDeliveryMode\(\)/);
const plan = read("src/lib/baoPlan.ts");
const pick = (name) => { const at = plan.indexOf(name); return plan.slice(at, plan.indexOf("\n}", at) + 2); };
// 27/12/2026: a leitura da fala mora em baoPeople.ts (leve, usada também pela página inicial).
const people = read("src/lib/baoPeople.ts");
const at = people.indexOf("export const unglueNumbers"), speech = people.slice(at, people.indexOf("\n\n", people.indexOf("export const plainSpeech", at)));
const source = [speech, ...["export function readBaoMode(", "export function readBaoModeStatement"].map(pick)].join("\n");
const names = [...new Set((source.match(/\b[A-Z][A-Z_]{3,}\b/g) || []))];
const consts = names.map((name) => (plan.match(new RegExp(`^const ${name}[^\\n]*`, "m")) || [""])[0]).join("\n");
const mod = new Module("plan"); mod._compile(ts.transpileModule(consts + "\n" + source, { compilerOptions: { module: 1, target: 9 } }).outputText, path.resolve("plan.js"));
const read1 = mod.exports.readBaoModeStatement;
for (const said of ["esquece entrega, vou buscar", "Esquece a entrega, vou buscar", "prefiro retirar", "quero retirar na loja"]) assert.strictEqual(read1(said), "pickup", said);
assert.strictEqual(read1("melhor entregar"), "delivery");
for (const said of ["tem entrega?", "quanto é a entrega", "quero 2 lanches pra retirar", "cadê minha entrega", "vou buscar um combo"]) assert.strictEqual(read1(said), null, said);
assert.match(plan, /food && !mentions\.length && words\.includes\("pessoas"\)/, "combo para N pessoas é sugestão, não escolha de nome");
const orders = read("src/components/ui/OrdersModal.tsx");
assert.match(orders, /\/pronto\/i\.test\(t\)\?"Pronto":/, "rótulo curto na retirada: não encavala com 'Retirado'");
assert.match(orders, /status!=="Pronto"&&!\(status==="Saiu para Entrega"&&!routeFresh\)&&<div className=\{styles\.next\}>/, "sem aviso repetido");
assert.match(read("src/components/layout/DFLAssist.module.css"), /\.turn\{display:grid;grid-template-columns:minmax\(0,1fr\)/, "conversa nunca anda de lado em 320 px");
assert.doesNotMatch(read("src/components/layout/Footer.module.css"), /\.apps ul\{/, "rodapé não impõe colunas ao seletor de lojas (CX32)");
assert.match(read("src/components/ui/PlatformChannels.module.css"), /\.sheet ul\{display:grid;grid-template-columns:minmax\(0,1fr\)/, "uma loja por linha");
console.log("OK conversa das pranchas");
