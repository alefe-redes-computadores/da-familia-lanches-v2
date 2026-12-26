"use strict";
// Admin fala como gente: nada de escuta, listener, snapshot, payload, backlog, outbox, fallback ou Firestore em texto de tela.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const ts=require("typescript");
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const jargon=/\bescutas?\b|sob demanda|listener|polling|snapshot|payload|backlog|outbox|fallback|firestore|\bem cache\b|\bdeploys?\b/i;
const attrs=new Set(["title","label","aria-label","placeholder","section","detail","description"]);
const bad=[];
for(const file of [...walk("src/components/admin"),...walk("src/app/admin")].filter(f=>f.endsWith(".tsx"))){
  const sf=ts.createSourceFile(file,fs.readFileSync(file,"utf8"),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
  const visit=node=>{
    let text="";
    if(ts.isJsxText(node))text=node.text;
    else if(ts.isJsxAttribute(node)&&attrs.has(node.name.getText(sf))&&node.initializer&&ts.isStringLiteral(node.initializer))text=node.initializer.text;
    if(text&&jargon.test(text))bad.push(`${file}: ${text.trim().slice(0,90)}`);
    ts.forEachChild(node,visit);
  };
  visit(sf);
}
assert.deepEqual(bad,[],"texto técnico visível no Admin");
console.log("OK: Admin sem expressões técnicas nos textos de tela");
