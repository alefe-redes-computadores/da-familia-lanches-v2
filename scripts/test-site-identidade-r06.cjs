const assert = require("node:assert/strict");
const fs = require("node:fs");
const read = (file) => fs.readFileSync(file, "utf8");
const png = (file) => { const data = fs.readFileSync(`public/${file}`); return { width: data.readUInt32BE(16), height: data.readUInt32BE(20), alpha: data[25] === 6 }; };

for (const [file, size, alpha] of [["icon-192x192.png", 192, true], ["icon-512x512.png", 512, true], ["icon-maskable-512x512.png", 512, false], ["apple-touch-icon.png", 180, false], ["notification-icon.png", 96, true], ["admin-notification-badge.png", 96, true], ["command-notification-192.png", 192, true]])
  assert.deepEqual(png(file), { width: size, height: size, alpha }, `${file}: tamanho e transparência da plataforma`);

// DFL COMMAND: somente notificações administrativas.
assert.match(read("public/admin-sw.js"), /icon:"\/command-notification-192\.png\?v=r06"/);
for (const file of ["public/customer-sw.js", "public/manifest.json", "src/app/layout.tsx", "src/app/admin/layout.tsx", "src/app/admin-manifest.webmanifest/route.ts"])
  assert.doesNotMatch(read(file), /command/i, `${file} não usa a marca COMMAND`);
assert.match(read("public/customer-sw.js"), /badge:"\/notification-icon\.png/);
assert.match(read("scripts/generate-admin-android-assets.py"), /"command" \/ "notificacao\.png"/);
assert.match(read("scripts/prepare-client-android.py"), /public\/notification-icon\.png/);
// Cache: endereços versionados para o aparelho buscar a marca nova.
assert.doesNotMatch(read("public/manifest.json") + read("src/app/layout.tsx"), /\?v=23/);
console.log("Identidade R06: marca pública no Site; COMMAND só nas notificações administrativas.");
