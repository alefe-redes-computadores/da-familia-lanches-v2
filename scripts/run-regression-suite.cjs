#!/usr/bin/env node
// Roda a suíte reconciliada em paralelo; qualquer falha, demora excessiva ou arquivo ausente reprova.
const { spawn } = require("node:child_process"), fs = require("node:fs"), os = require("node:os");
const tests = JSON.parse(fs.readFileSync("scripts/data/regression-suite.json", "utf8")).testes;
const run = (file) => new Promise((done) => {
  let out = "";
  const child = spawn(process.execPath, [file], { timeout: 120000 });
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { out += chunk; });
  child.on("close", (code) => done({ file, ok: code === 0, out }));
});
(async () => {
  const queue = [...tests], failed = [];
  await Promise.all(Array.from({ length: Math.max(2, Math.min(6, os.cpus().length)) }, async () => {
    while (queue.length) { const result = await run(queue.shift()); if (!result.ok) failed.push(result); }
  }));
  for (const result of failed) console.error(`FALHOU ${result.file}\n${result.out.slice(-1500)}`);
  console.log(`Suíte reconciliada: ${tests.length - failed.length} de ${tests.length} passaram`);
  process.exit(failed.length ? 1 : 0);
})();
