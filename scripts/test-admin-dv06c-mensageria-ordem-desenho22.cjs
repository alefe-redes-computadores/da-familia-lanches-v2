const fs=require('fs');
const s=fs.readFileSync('src/components/admin/MessagingCenterAdmin.tsx','utf8');
const at=t=>{const i=s.indexOf(t);if(i<0)throw new Error('falta: '+t);return i};
const order=['className={styles.metrics}','className={styles.emptyState}','Localizar mensagem','Verificar integrações','Proteções de envio','Diagnóstico avançado','className={styles.statusChips}'].map(at);
for(let i=1;i<order.length;i++) if(order[i]<=order[i-1]) throw new Error('ordem do desenho 22 quebrada na posição '+i);
if(!/id="dfl-msg-search"/.test(s)) throw new Error('busca precisa do id para o atalho Localizar mensagem');
if(/Diagnosticar pontes/.test(s.slice(at('Diagnóstico avançado'),at('className={styles.statusChips}')))) throw new Error('Diagnosticar pontes deve ficar em Verificar integrações');
console.log('Mensageria na ordem do desenho 22: OK');
