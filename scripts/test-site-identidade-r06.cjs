const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (file) => fs.readFileSync(file, "utf8");
const png = (file) => { const data = fs.readFileSync(`public/${file}`); return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), alpha: data[25] === 6 }; };

for (const [file, size, alpha] of [["icon-192x192.png", 192, true], ["icon-512x512.png", 512, true], ["icon-maskable-512x512.png", 512, false], ["apple-touch-icon.png", 180, false], ["notification-icon.png", 96, true], ["admin-notification-badge.png", 96, true], ["command-notification-192.png", 192, true]])
  assert.deepEqual(png(file), { width: size, height: size, alpha }, `${file}: tamanho e transparência da plataforma`);

// DFL COMMAND é a identidade de toda a administração (dono, 28/12/2026); o cliente nunca o vê.
assert.match(read("public/admin-sw.js"), /icon:"\/command-notification-192\.png\?v=r06"/);
for (const file of ["public/customer-sw.js", "public/manifest.json", "public/manifest-hml.json", "src/app/layout.tsx"])
  assert.doesNotMatch(read(file), /command/i, `${file} não usa a marca COMMAND`);
assert.match(read("public/customer-sw.js"), /badge:"\/notification-icon\.png/);
assert.match(read("src/lib/appIdentity.ts"), /adminName: IS_HML \? "HML · DFL COMMAND" : "DFL COMMAND"/);
assert.match(read("android-admin/app/src/main/res/values/strings.xml"), />DFL COMMAND</);
assert.match(read("scripts/generate-admin-android-assets.py"), /"command" \/ "notificacao\.png"/);
assert.match(read("scripts/prepare-client-android.py"), /public\/notification-icon\.png/);
// Cache: endereços versionados para o aparelho buscar a marca nova.
assert.doesNotMatch(read("public/manifest.json") + read("src/app/layout.tsx"), /\?v=23/);
console.log("Identidade R06: marca pública no Site; DFL COMMAND em toda a administração.");

// Abertura: só onde há espera real, sem temporizador, com movimento reduzido; Admin usa DFL COMMAND.
const opening = read("src/components/ui/BrandOpening.tsx") + read("src/components/ui/BrandOpening.module.css") + read("src/app/acompanhar/loading.tsx") + read("src/app/admin/loading.tsx");
assert.doesNotMatch(opening, /setTimeout|setInterval/);
assert.match(read("src/app/admin/loading.tsx"), /variant="command"/);
assert.doesNotMatch(read("src/app/acompanhar/loading.tsx"), /command/i);
assert.match(opening, /prefers-reduced-motion/);
for (const file of ["src/app/admin/page.tsx", "src/components/tracking/TrackingExperience.tsx"]) assert.match(read(file), /<BrandOpening/);
assert.match(read("src/components/admin/AdminAuthGate.tsx"), /<BrandMark variant="command"/);
assert.match(read("scripts/generate-identity-r06.py"), /admin-icon-maskable/);
assert.match(read("scripts/client_android_splash_premium.py"), /brand\/r06\/da-familia\/master-dark-transparente\.png/);
console.log("Identidade R06: abertura oficial nas esperas reais; Admin com DFL COMMAND.");

// A loja chega desenhada do servidor: uma abertura na raiz a esconderia até o JavaScript carregar.
assert.equal(require("node:fs").existsSync("src/app/loading.tsx"), false, "a vitrine não pode ficar atrás de uma tela de abertura");
