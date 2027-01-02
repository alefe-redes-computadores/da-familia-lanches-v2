// S19-R06/R07: visitante vê o mesmo estado da conta, e a recusa do WhatsApp sobrevive à recarga.
const assert=require("node:assert/strict"),{loadTs}=require("./lib/ts-module-loader.cjs");
const store=new Map();
global.window={localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},dispatchEvent(){return true}};
global.localStorage=window.localStorage;

const pref=loadTs("src/lib/noticePreference.ts");
assert.equal(pref.readWhatsAppChoice("a"),true);
pref.saveWhatsAppChoice("a",false);
assert.equal(loadTs("src/lib/noticePreference.ts").readWhatsAppChoice("a"),false,"recusa vale após recarregar");
assert.equal(pref.readWhatsAppChoice("b"),true,"a escolha de uma conta não passa para outra");

// Aparelho novo com conta: vale a recusa registrada no último pedido; sem registro, segue o padrão.
assert.equal(pref.inheritedWhatsAppChoice("novo",false),false);
assert.equal(pref.inheritedWhatsAppChoice("novo",undefined),true);
pref.saveWhatsAppChoice("novo",true);
assert.equal(pref.inheritedWhatsAppChoice("novo",false),true,"a escolha deste aparelho prevalece");

const guest=loadTs("src/lib/guestContinuity.ts"),view=loadTs("src/lib/publicOrderProjection.ts");
guest.rememberGuestOrder({id:"p1",trackingKey:"k".repeat(32),status:"Pendente",total:30,deliveryMode:"delivery",createdAt:Date.now(),customerName:"Teste",items:[{name:"Uai",quantity:1}]});
const title=()=>{const o=guest.readGuestOrders().find(x=>x.id==="p1");return view.publicOrderPresentation(view.sitePublicStage(o.status,o.accepted===true),"delivery").title};
const before=title();
guest.updateGuestOrderStatus("p1","Pendente",{accepted:true});
assert.equal(guest.readGuestOrders().find(x=>x.id==="p1").accepted,true,"aceite chega ao visitante");
assert.notEqual(title(),before,"pedido aceito não continua como recebido");
assert.equal(title(),view.publicOrderPresentation("confirmed","delivery").title);
console.log("ok site-s19-estado-preferencia");
