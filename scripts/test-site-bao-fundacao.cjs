// Gate arquitetural (AX61–AX69): capacidades novas do Bão herdam a fundação em vez de criar apresentação paralela.
const fs=require("fs"),path=require("path"),assert=require("assert/strict");
const read=f=>fs.readFileSync(f,"utf8"),dir=d=>fs.readdirSync(d).filter(f=>/\.tsx?$/.test(f)).map(f=>path.join(d,f));
const files=[...dir("src/components/ui/bao"),...dir("src/components/layout").filter(f=>/DFLAssist/.test(f)),...dir("src/components/layout/bao-chat")];
for(const f of files){const s=read(f);
  if(!f.endsWith("BaoSelect.tsx"))assert(!/type=(\{[^}]*)?"(radio|checkbox)"/.test(s),`${f}: escolha deve usar BaoSelect`);
  if(!f.endsWith("BaoKit.tsx"))assert(!/<progress[\s>]/.test(s),`${f}: barra deve usar BaoMeter/BaoLeftover`);
  assert(!/\p{Extended_Pictographic}/u.test(s.replace(/[©®™]/g,"")),`${f}: emoji no lugar de ícone`);
  assert(!/from "(react-icons|@heroicons|@fortawesome|@mui\/icons)/.test(s),`${f}: biblioteca de ícones paralela`);}
const icons=read("src/components/ui/bao/baoIcons.ts");
for(const k of ["budget","promotion","bag","simulation","people","compare","delivery","pickup","address","hours","support","order","pix","card","cash","summary","resume","adjust","undo","unavailable"])assert(new RegExp(`\\b${k}: \\w`).test(icons),`ícone semântico ausente: ${k}`);
const view=read("src/components/ui/bao/BaoResponseView.tsx");
assert(/BAO_ICON/.test(view)&&/<BaoSelect/.test(view)&&/<BaoProduct/.test(view),"respostas compostas pela fundação");
assert(/BaoProduct|BaoTile/.test(read("src/components/layout/DFLAssistPlan.tsx"))&&/<BaoMark/.test(read("src/components/layout/DFLAssistPlan.tsx")),"simulação e coleções na fundação");
// AX72/AX73: cor por assunto em uma só autoridade; preço comum neutro; verde só para economia e saldo.
assert(/economy: \["budget", "promotion", "saving"\]/.test(icons)&&/payment: \["pix", "card", "cash", "summary"\]/.test(icons)&&/return "neutral"/.test(icons),"tons semânticos");
assert(!/economy: \[[^\]]*"(pix|card|cash)"/.test(icons),"pagamento não indica aprovação");
for(const f of ["BaoSelect","BaoProduct"])assert(!/\bb\{[^}]*ui-success/.test(read(`src/components/ui/bao/${f}.module.css`)),`${f}: preço comum não é verde`);
// AX81/AX86 e gates de dívida: folhas do Bão sem remendo, sem cor literal própria, sem classe órfã.
const sheets=[...fs.readdirSync("src/components/ui/bao").map(f=>path.join("src/components/ui/bao",f)),...fs.readdirSync("src/components/layout").filter(f=>/DFLAssist(Plan|HelpDesk|Order|Invitation|FloatingNudge)?\.module\.css$/.test(f)).map(f=>path.join("src/components/layout",f))].filter(f=>f.endsWith(".module.css"));
const code=[...files,...dir("src/components/ui/bao")].map(read).join("\n");
const orphans=[];
for(const f of sheets){const css=read(f).replace(/\/\*[\s\S]*?\*\//g,"");
  assert(!css.includes("!important"),`${f}: !important como remendo`);
  const bare=css.replace(/var\(--[\w-]+,\s*#[0-9a-fA-F]+\)/g,"").replace(/\[data-kind=[^{]*\{color:#a4457c\}/g,"").replace(/#1f1b14[0-9a-f]{2}/g,"").replace(/#fff\b/g,"");
  assert(!/#[0-9a-fA-F]{6}\b/.test(bare),`${f}: cor literal fora da autoridade (${bare.match(/#[0-9a-fA-F]{6}/)})`);
  if(f.includes("BaoControls"))continue;
  const base=path.basename(f);
  const users=[...files].filter(t=>read(t).includes(base)).map(read).join("\n");
  for(const name of new Set([...css.replace(/from "[^"]*"/g,"").matchAll(/\.([a-zA-Z][\w-]*)(?=[^{};]*\{)/g)].map(m=>m[1]))){
    if(/^(lucide)$/.test(name))continue;
    if(!new RegExp(`styles?\\w*(\\.${name}\\b|\\[)`,"i").test(users)&&!users.includes(`.${name}`))orphans.push(`${base}:.${name}`);
  }
}
assert.deepEqual(orphans,[],`classes órfãs: ${orphans.join(" ")}`);
for(const [f,sel] of [["src/components/ui/bao/BaoKit.module.css","primary"],["src/components/ui/bao/BaoProduct.module.css","action"],["src/components/layout/DFLAssistPlan.module.css","add"],["src/components/layout/DFLAssistHelpDesk.module.css","primary"]])
  assert(new RegExp(`\\.${sel}\\{composes:(primary|secondary) from "[^"]*BaoControls\\.module\\.css"`).test(read(f)),`${f}: .${sel} deve compor o controle compartilhado`);
// Quem compõe um controle não redeclara o que a base já define: entre folhas a ordem é indefinida (o conflito some na origem).
const controls=read("src/components/ui/bao/BaoControls.module.css");
const propsOf=(name)=>{const body=controls.match(new RegExp(`(?:^|\\n)\\.${name}\\{([^}]*)\\}`))?.[1]??"";const own=body.split(";").map(d=>d.split(":")[0].trim()).filter(p=>p&&p!=="composes");const base=body.match(/composes:(\w+)/)?.[1];return [...own,...(base?propsOf(base):[])];};
for(const f of sheets)for(const m of read(f).matchAll(/\.([\w-]+)\{composes:(\w+) from "[^"]*BaoControls\.module\.css";?([^}]*)\}/g)){
  const again=m[3].split(";").map(d=>d.split(":")[0].trim()).filter(p=>p&&propsOf(m[2]).includes(p));
  assert.deepEqual(again,[],`${f}: .${m[1]} redeclara ${again.join(", ")} do controle ${m[2]}`);
}
console.log("ok bao-fundacao");
