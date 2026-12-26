process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const root='__SITE__/node_modules/firebase-admin/lib/';
const {initializeApp}=require(root+'app');const {getFirestore,Timestamp}=require(root+'firestore');
const app=initializeApp({projectId:'da-familia-lanches'});const db=getFirestore(app);
const now=Date.now();
const itens=(k)=>[
 [{nome:'Uai',quantidade:2,preco:24.99,observacao:'Sem cebola, por favor. Capricha no molho.',adicionais:[{nome:'Bacon',quantidade:1,preco:4}]},{nome:'Coca-Cola 1L',quantidade:1,preco:9}],
 [{nome:'X-Tudo da Família com nome bem comprido especial de quinta',quantidade:1,preco:39.9,removidos:['Tomate'],adicionais:[{nome:'Cheddar',quantidade:2,preco:3},{nome:'Ovo',quantidade:1,preco:2}]},{nome:'Combo Casal',quantidade:1,preco:64.99},{nome:'Batata Frita',quantidade:1,preco:18},{nome:'Guaraná 2L',quantidade:1,preco:12}],
 [{nome:'X-Burger',quantidade:1,preco:16}]][k%3];
const rows=[
 ['DEMO-1001','Pendente',false,'Entrega','Pix',2,0],
 ['DEMO-1002','Pendente',false,'Retirada','Cartão',9,1],
 ['DEMO-1003','Em Produção',false,'Entrega','Dinheiro',18,0],
 ['DEMO-1004','Em Produção',false,'Entrega','Cartão',47,2],
 ['DEMO-1005','Pronto',false,'Retirada','Pix',31,2],
 ['DEMO-1006','Pronto',false,'Entrega','Pix',26,1],
 ['DEMO-1007','Saiu para Entrega',false,'Entrega','Dinheiro',38,0],
 ['DEMO-1008','Agendado',false,'Entrega','Pix',5,1],
 ['DEMO-1009','Finalizado',false,'Entrega','Cartão',180,0],
 ['DEMO-1010','Cancelado',false,'Retirada','Pix',220,2]];
const nomes=['Cliente Fictício Ana','Cliente Fictício Bruno','Maria Aparecida de Nome Fictício Muito Longo da Silva','Cliente Fictício Davi','Cliente Fictício Elisa','Cliente Fictício Fábio','Cliente Fictício Gi','Cliente Fictício Hugo','Cliente Fictício Iara','Cliente Fictício João'];
(async()=>{
 const old=await db.collection('Pedidos').get();await Promise.all(old.docs.map(d=>d.ref.delete()));
 for(let i=0;i<rows.length;i++){const [id,status,_,tipo,pag,min,k]=rows[i];const lines=itens(k);
  const sub=lines.reduce((s,l)=>s+l.preco*l.quantidade+(l.adicionais||[]).reduce((a,b)=>a+b.preco*b.quantidade,0),0);
  const frete=tipo==='Entrega'?8:0;
  await db.collection('Pedidos').doc(id).set({userName:nomes[i],userPhone:'(00) 90000-00'+String(i).padStart(2,'0'),userEmail:'c'+i+'@exemplo.invalid',userId:'ficticio-'+i,
  endereco:tipo==='Entrega'?'Rua Fictícia das Palmeiras, '+(100+i)+' - Jardim Quebec (casa de portão azul, fundos)':'',bairro:tipo==='Entrega'?'Jardim Quebec':'',
  tipoEntrega:tipo==='Entrega'?'delivery':'pickup',metodoPagamento:({Pix:'pix',Cartão:'card',Dinheiro:'cash'})[pag],itens:lines,subtotal:sub,taxaEntrega:frete,total:sub+frete,status,observacao:i===0?'Interfone quebrado, ligar quando chegar.':'',...(pag==='Dinheiro'?{troco:100}:{}),
  ...(status==='Agendado'?{scheduledFor:Timestamp.fromMillis(now+3*3600000)}:{}),
  data:Timestamp.fromMillis(now-min*60000),createdAt:Timestamp.fromMillis(now-min*60000)});}
 await db.collection('settings').doc('loja').set({mode:'manual_open',updatedAt:Timestamp.fromMillis(now)},{merge:true});
 console.log('ok');process.exit(0)})();
