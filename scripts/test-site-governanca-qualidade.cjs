// Gate de governança (Q09 cobertura e Q11 integridade): o que entra no produto não fica invisível à fiscalização.
const fs = require("fs");
const assert = require("assert");
const root = process.argv[2] || ".";
const at = (p) => `${root}/${p}`;
const walk = (d) => fs.readdirSync(at(d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const workflows = walk(".github/workflows").map((f) => fs.readFileSync(at(f), "utf8"));
const wf = workflows.join("\n");
// Só conta teste realmente executado (todos os arquivos de um comando "node ..."), não o que aparece em filtro de caminho.
const invoked = (text) => new Set([...text.matchAll(/\bnode [^\n]*/g)].flatMap((l) => l[0].match(/scripts\/[A-Za-z0-9_.-]+\.(?:cjs|mjs)/g) || []));
const run = invoked(wf);
// Suíte reconciliada: conta como executada só quando a esteira chama o executor; a lista não encolhe em silêncio.
const suite = JSON.parse(fs.readFileSync(at("scripts/data/regression-suite.json"), "utf8")).testes;
assert.ok(run.has("scripts/run-regression-suite.cjs"), "a suíte reconciliada precisa rodar na esteira");
assert.ok(suite.length >= Number("155"), `suíte reconciliada encolheu: ${suite.length} de 155`);
assert.deepStrictEqual(suite.filter((f) => !fs.existsSync(at(f))), [], "a suíte lista teste que não existe");
suite.forEach((f) => run.add(f));
// Jornadas reais: contam quando a esteira chama o roteiro que as executa.
if (/run-journeys\.sh/.test(wf)) invoked(fs.readFileSync(at("tools/run-journeys.sh"), "utf8")).forEach((f) => run.add(f));
assert.ok(run.has("scripts/test-site-jornadas-emulador.cjs"), "as jornadas reais precisam rodar em toda PR");
const exc = JSON.parse(fs.readFileSync(at("scripts/data/quality-exceptions.json"), "utf8"));
// Tetos congelados em 29/12/2026: as listas só podem diminuir.
const TETO_TESTES = Number("0");
const TETO_ROTAS = Number("0");
assert.ok(exc.testesForaDaEsteira.length <= TETO_TESTES, "lista de testes fora da esteira cresceu");
assert.ok(exc.rotasSemTeste.length <= TETO_ROTAS, "lista de rotas sem teste cresceu");

const all = fs.readdirSync(at("scripts")).filter((f) => /^(test-.*\.(cjs|mjs)|.*\.test\.mjs)$/.test(f)).map((f) => `scripts/${f}`);
const legacy = new Set(exc.testesForaDaEsteira);
const loose = all.filter((f) => !run.has(f) && !legacy.has(f));
assert.deepStrictEqual(loose, [], `teste fora da esteira (registre no workflow): ${loose.join(", ")}`);
const gone = [...wf.matchAll(/node (scripts\/[A-Za-z0-9_.-]*test[A-Za-z0-9_.-]*\.(?:cjs|mjs))/g)].map((m) => m[1]).filter((f) => !fs.existsSync(at(f)));
assert.deepStrictEqual(gone, [], `esteira chama teste que não existe: ${gone.join(", ")}`);

const gate = fs.readFileSync(at(".github/workflows/site-sales-protection.yml"), "utf8");
assert.ok(!/continue-on-error:\s*true/.test(gate) && !/scripts\/test-[^\n]*\|\|\s*(true|:)/.test(gate), "a proteção de vendas não pode ignorar falha");

// Piso: a proteção que roda em toda PR não perde testes em silêncio.
const PISO_PROTECAO = Number("288");
const naProtecao = invoked(gate).size;
assert.ok(naProtecao >= PISO_PROTECAO, `lista de testes da proteção encolheu: ${naProtecao} de ${PISO_PROTECAO}`);

const registered = all.filter((f) => run.has(f)).map((f) => fs.readFileSync(at(f), "utf8"));
// O contrato anônimo é exercitado pelas jornadas, rota por rota, contra o app no ar.
registered.push(fs.readFileSync(at("scripts/data/anonymous-route-contract.json"), "utf8"));
const names = (f) => {
  const url = f.replace("src/app", "").replace(/\/(page\.tsx|route\.ts)$/, "");
  return [f, f.replace("src/", ""), ...(url.length > 1 ? [`${url}'`, `${url}"`, `${url}\``, `${url}?`, `${url}/route`, `${url}/page`] : [])];
};
const known = new Set(exc.rotasSemTeste);
const blind = walk("src/app").filter((f) => /\/(page\.tsx|route\.ts)$/.test(f) && !known.has(f) && !registered.some((t) => names(f).some((n) => t.includes(n))));
assert.deepStrictEqual(blind, [], `tela ou API sem nenhum teste na esteira: ${blind.join(", ")}`);
console.log(`OK governança: ${registered.length - 1} testes na esteira, ${exc.testesForaDaEsteira.length} antigos fora e ${exc.rotasSemTeste.length} rotas sem teste declarados`);
