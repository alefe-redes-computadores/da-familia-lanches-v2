// A vitrine nasce no servidor com cardápio, campanha e aviso da loja: sem espera extra, sem salto e sem foto gigante.
const fs = require("fs"), assert = require("assert");
const read = (file) => fs.readFileSync(file, "utf8");
const page = read("src/app/page.tsx"), home = read("src/app/HomeView.tsx");
assert.match(page, /Promise\.all\(\[initialCatalog\(\), initialCampaign\(\), initialStoreStatus\(\)\]\)/);
assert.match(page, /<SeededVisualCampaign seed=\{campaign\}><HomeView seedStatus=\{store\} \/>/);
assert.match(home, /shopStatus\.confirmed === true \? shopStatus : seedStatus \?\? shopStatus/, "a leitura do navegador prevalece");
assert.match(home, /resolveOperationalNotice\(noticeStatus,operationNow\)/);
assert.match(home, /"\(max-width: 699px\) 40vw, 280px"/, "foto da oferta no tamanho do quadro");
assert.doesNotMatch(read("src/lib/integration/server/storeStatusRead.ts"), /testAllowedEmails/, "lista de teste não vai para a página");
assert.match(read("src/app/api/public/visual-campaigns/route.ts"), /readPublicVisualCampaigns/, "uma leitura só de campanha");
console.log("OK abertura da vitrine pelo servidor");
