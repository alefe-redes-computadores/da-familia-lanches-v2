process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const {initializeApp}=require(''+process.cwd()+'/node_modules/firebase-admin/lib/app');
const {getFirestore,Timestamp}=require(''+process.cwd()+'/node_modules/firebase-admin/lib/firestore');
const {getAuth}=require(''+process.cwd()+'/node_modules/firebase-admin/lib/auth');
const app=initializeApp({projectId:'da-familia-lanches'});const db=getFirestore(app);
(async()=>{
 try{await getAuth(app).createUser({email:'alefejohsefe@gmail.com',emailVerified:true,password:'teste-local-123',displayName:'Teste Local'})}catch(e){console.log('user',e.code)}
 const now=Date.now();const nomes=['Cliente Fictício A','Cliente Fictício B','Cliente Fictício C','Cliente Fictício D','Cliente Fictício E'];
 const st=['Pendente','Em Produção','Pronto','Saiu para Entrega','Agendado'];
 for(let i=0;i<5;i++){await db.collection('Pedidos').doc('DEMO-'+(1001+i)).set({
  userName:nomes[i],userPhone:'(00) 00000-000'+i,userEmail:'cliente'+i+'@exemplo.invalid',
  endereco:'Rua Fictícia, '+(10+i)+' - Bairro Teste',tipoEntrega:i%2?'Retirada':'Entrega',metodoPagamento:i%2?'Pix':'Cartão',
  itens:[{nome:'Uai',quantidade:1+i%2,preco:24.99},{nome:'Coca-Cola 1L',quantidade:1,preco:9}],total:33.99+i*5,status:st[i],
  data:Timestamp.fromMillis(now-i*7*60000),createdAt:Timestamp.fromMillis(now-i*7*60000)});}
 console.log('seed ok');process.exit(0)})();
