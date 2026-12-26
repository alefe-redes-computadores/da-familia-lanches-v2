const fs=require('fs');
const css=fs.readFileSync('src/components/admin/MessagingCenterAdmin.module.css','utf8');
const tsx=fs.readFileSync('src/components/admin/MessagingCenterAdmin.tsx','utf8');
for(const n of [1,2,3,4]) if(!new RegExp('\\.metrics>div:nth-child\\('+n+'\\) svg\\{color:#').test(css)) throw new Error('ícone '+n+' sem cor do estado');
if(!/envio manual desativado/.test(tsx)||!/data && !data\.manualBridgeEnabled/.test(tsx)) throw new Error('aviso "envio manual desativado" só após consultar e quando o servidor confirma');
console.log('Mensageria: cores dos estados e aviso de envio manual OK');
