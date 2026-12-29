/** R17 Convergência II: dados antigos da homologação e falas do Bão do parecer. */
const assert=require("node:assert/strict");const {loadTs}=require("./lib/ts-module-loader.cjs");
const {withFulfillment}=loadTs("src/lib/fulfillment.ts");
const old={tipoEntrega:"pickup",status:"Saiu para Entrega",total:33.99};
assert.equal(withFulfillment(old).status,"Pronto","retirada antiga em rota é lida como pronta");
assert.equal(old.status,"Saiu para Entrega","o registro não muda");
assert.equal(withFulfillment({tipoEntrega:"Retirada",status:"Saiu para Entrega"}).status,"Pronto");
assert.equal(withFulfillment({tipoEntrega:"delivery",status:"Saiu para Entrega"}).status,"Saiu para Entrega");
assert.equal(withFulfillment({tipoEntrega:"pickup",status:"Finalizado"}).status,"Finalizado");
const s=loadTs("src/lib/baoSchedule.ts");
assert.deepEqual(s.readBaoSchedule("e amanhã às 20h?",null),{day:"amanhã",time:"20h"},"dia e hora valem mesmo depois de outro assunto");
assert.equal(s.readBaoSchedule("amanhã às 20h vocês abrem?",null),null);
const svc=loadTs("src/lib/baoService.ts");
for(const q of ["quero reagendar meu pedido","reagendar para sábado","posso remarcar?"])assert.equal(svc.classifyBaoService(q),"reschedule",q);
assert.equal(svc.classifyBaoService("cancelar meu agendamento"),"cancel");
const plan=loadTs("src/lib/baoPlan.ts");const {products}=loadTs("src/data/products.ts");
const juice={id:"j",name:"Del Valle Uva 450ml",price:5,category:"bebidas",description:""};
for(const q of ["o HML10 vale?","o cupom vale?"])assert.equal(plan.findBaoMentions([...products,juice],q).length,0,q);
assert.ok(plan.findBaoMentions([juice],"quero um del valle uva").length,"o suco continua encontrado pelo nome");
const seed=loadTs("src/lib/hmlSeed/policy.ts").buildOrders(Date.now(),"conta-teste-hml");
const {isPixOrder}=loadTs("src/lib/integration/pixCustomerPolicy.ts");
assert.ok(seed.some(o=>isPixOrder(o.data)),"a carga fictícia tem pedido Pix que o COMMAND reconhece, como o do Site");
const {currentStatus}=loadTs("src/lib/fulfillment.ts");
const {canTransitionOrderStatus}=loadTs("src/lib/orderStatus.ts");
assert.equal(canTransitionOrderStatus(currentStatus(old),"Finalizado",true),true,"o servidor aceita concluir a retirada que a tela oferece");
assert.equal(require("node:fs").readFileSync("src/app/api/admin/orders/stage/route.ts","utf8").includes("currentStatus(order)"),true);
const {legacyPatch,LEGACY_TARGETS}=loadTs("src/lib/hmlSeed/legacy.ts");
assert.deepEqual(legacyPatch({hmlSynthetic:true,metodoPagamento:"Pix"}),{sourceSystem:"dfl_site"});
for(const no of [{metodoPagamento:"Pix"},{hmlSynthetic:true,metodoPagamento:"Cartão"},{hmlSynthetic:true,metodoPagamento:"Pix",sourceSystem:"dfl_site"},undefined])assert.equal(legacyPatch(no),null,"nada além do pedido fictício antigo em Pix");
assert.deepEqual(Object.keys(legacyPatch({hmlSynthetic:true,metodoPagamento:"Pix",status:"Agendado"})),["sourceSystem"],"sem data, pagamento ou situação inventados");
assert.ok(!LEGACY_TARGETS.includes("HML-1009")&&!LEGACY_TARGETS.includes("HML-1013"),"ficam pedidos antigos para a leitura de legado");
const catalog=loadTs("src/lib/hmlSeed/catalog.ts");
const offer=catalog.buildCatalogDocs().find((d)=>d.path==="CatalogoProdutos/combo-5-uai");
const link=loadTs("src/lib/commercialLinks.ts").DEFAULT_COMMERCIAL_LINKS.find((l)=>l.code==="5uai");
assert.equal(link.productId,offer.data.id,"o link de campanha tem produto no cardápio da homologação");
assert.ok(link.label.includes(String(offer.data.price).replace(".",",")),"o preço é o do próprio link");
assert.equal(offer.data.bundleItems,undefined,"sem composição inventada");
assert.ok(!products.some((p)=>p.id==="combo-5-uai"),"a oferta fica só na homologação");
assert.match(require("node:fs").readFileSync("src/components/ui/useCouponQuote.ts","utf8"),/setTimeout\(\(\) => \{ setQuote\(\{[^}]*failed: true/,"a conferência do cupom tem prazo");
// Papéis: quem grava é só o proprietário; a conta de teste da homologação avança pedidos (aceite e etapas) e lê.
const fsx=require("node:fs"),walk=(d)=>fsx.readdirSync(d,{withFileTypes:true}).flatMap((e)=>e.isDirectory()?walk(`${d}/${e.name}`):e.name==="route.ts"?[`${d}/${e.name}`]:[]);
for(const file of walk("src/app/api/admin")){const source=fsx.readFileSync(file,"utf8"),writes=/export async function (POST|PUT|PATCH|DELETE)/.test(source),stage=/orders\/(accept|stage)\/route\.ts$/.test(file);
  assert.equal(source.includes("isOrderOperator"),stage,`avanço de pedido só em aceite e etapas: ${file}`);
  // Mandato de 29/12: as duas rotas de Pix aceitam a conta de teste só na homologação (isAdminReader, fechada fora dela).
  const pix=/orders\/(confirm-pix|pix-moment)\/route\.ts$/.test(file);
  assert.equal(source.includes("isPixOperator"),pix,`autoridade de Pix só nas rotas de Pix: ${file}`);
  if(writes&&!stage&&!pix)assert.match(source,/isAdminEmail|verifyAdmin|requireAdmin|isAdmin\b/,`rota que grava exige administrador permanente: ${file}`);}
console.log("OK: convergência R17");
