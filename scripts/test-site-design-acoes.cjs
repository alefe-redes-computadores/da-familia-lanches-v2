#!/usr/bin/env node
// Sistema de design: botões soltos só diminuem, e a família de ações contextuais tem uma única autoridade.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`]));
const sources = walk("src").filter((file) => file.endsWith(".tsx") && file !== "src/components/ui/DflButton.tsx");
const baseline = JSON.parse(fs.readFileSync("scripts/data/design-button-baseline.json", "utf8")).rawButtons;

const grown = sources.map((file) => [file, (fs.readFileSync(file, "utf8").match(/<button\b/g) || []).length])
  .filter(([file, count]) => count > (baseline[file] ?? 0))
  .map(([file, count]) => `${file}: ${count} (limite ${baseline[file] ?? 0})`);
assert.deepEqual(grown, [], "botão solto novo: use DflButton, DflContextAction ou BaoSelect/BaoChoices");

// Membros da família: se o texto existir numa tela, tem de vir do componente compartilhado.
const FAMILY = ["Ver horários disponíveis", "Alterar horário", "Perguntar ao cliente", "Editar este endereço", "Receber em outro endereço", "Editar itens", "Conferir Meus Pedidos", "Consultar taxa deste bairro"];
// O Bão tem autoridade própria para as ações dele (BaoControls, gate test-site-bao-fundacao).
const appSources = sources.filter((file) => !/\/(bao-chat\/|DFLAssist|ui\/bao\/)/.test(file));
for (const label of FAMILY) {
  const uses = appSources.flatMap((file) => [...fs.readFileSync(file, "utf8").matchAll(new RegExp(`>\\s*${label}\\s*</([A-Za-z]+)>`, "g"))].map((match) => [file, match[1]]));
  assert.ok(uses.length > 0, `ação sumiu: ${label}`);
  assert.deepEqual(uses.filter(([, tag]) => tag === "button" || tag === "a"), [], `${label}: use DflContextAction`);
}
// A aparência da família mora só em DflButton.module.css.
const redefined = walk("src").filter((file) => file.endsWith(".css") && !file.endsWith("DflButton.module.css"))
  .filter((file) => /data-dfl-action=["']?contextual|r55ScheduleReveal|\.editAddress|\.changeAddress|\.gaps button/.test(fs.readFileSync(path.resolve(file), "utf8")));
assert.deepEqual(redefined, [], "a ação contextual foi redefinida fora do componente compartilhado");
// Telas do cliente: sem rótulo ornamental espaçado (determinação do dono: sem "eyebrow" editorial).
const spaced=[];const walkCss=(d)=>fs.readdirSync(d,{withFileTypes:true}).forEach((e)=>{const f=d+'/'+e.name;if(e.isDirectory())return walkCss(f);if(f.endsWith('.css')&&!/admin|hml/i.test(f)&&/letter-spacing:\s*0?\.(0[89]|1\d*)em/.test(fs.readFileSync(f,'utf8')))spaced.push(f);});
walkCss('src');assert.deepEqual(spaced,[],'rótulo espaçado em tela de cliente');
console.log(`OK design: ${FAMILY.length} ações contextuais numa só autoridade; botões soltos sem crescimento`);
