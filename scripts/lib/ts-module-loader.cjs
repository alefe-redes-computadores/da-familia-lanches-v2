"use strict";
// Carrega módulos TypeScript do Site para testes de comportamento, resolvendo o alias "@/…" e importações relativas.
// Testes não devem depender de texto/estrutura do código-fonte quando a regra pode ser executada.
const fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const cache=new Map();
function resolveFile(spec,from){
 const base=spec.startsWith("@/")?path.join(process.cwd(),"src",spec.slice(2)):path.resolve(path.dirname(from),spec);
 for(const c of [base,base+".ts",base+".tsx",path.join(base,"index.ts")])if(fs.existsSync(c)&&fs.statSync(c).isFile())return c;
 return null;
}
function loadTs(file){
 const abs=path.resolve(file);if(cache.has(abs))return cache.get(abs).exports;
 const out=ts.transpileModule(fs.readFileSync(abs,"utf8"),{fileName:abs,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
 const mod={exports:{}};cache.set(abs,mod);
 const req=spec=>{const r=(spec.startsWith("@/")||spec.startsWith("."))?resolveFile(spec,abs):null;return r?loadTs(r):require(spec)};
 new Function("module","exports","require",out)(mod,mod.exports,req);
 return mod.exports;
}
module.exports={loadTs};
