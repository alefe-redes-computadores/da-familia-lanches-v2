import fs from 'node:fs';

const read=(file)=>fs.readFileSync(file,'utf8');
const ok=(value,label)=>{if(!value)throw new Error('V82.1: '+label);console.log('OK:',label)};
const local=read('src/components/admin/StoreOperationAdmin.module.css');
const global=read('src/components/admin/ui/admin-foundation.css');
const screen=read('src/components/admin/StoreOperationAdmin.tsx');
ok(screen.includes('useAdminFeedback')&&screen.includes('showFeedback'),'feedback da operação localizado');
ok((await import('node:fs')).readFileSync('src/components/admin/ui/AdminExperienceProvider.tsx','utf8').includes('<DflToast'),'correção local aplicada');
ok((await import('node:fs')).readFileSync('src/components/ui/DflToast.module.css','utf8').includes('grid-template-columns'),'fechar integrado ao cartão');
ok((global+(await import('node:fs')).readFileSync('src/components/ui/DflToast.module.css','utf8')+(await import('node:fs')).readFileSync('src/app/admin/admin-ui.css','utf8')).includes('env(safe-area-inset-bottom'),'área segura inferior respeitada');
ok(!local.includes('!important'),'botão não se desprende do toast');
ok(global.includes('DFL V82.1 — contrato móvel dos toasts globais'),'toast global reforçado');
ok(global.includes('grid-template-columns: 36px minmax(0, 1fr) 38px'),'layout global compacto');
ok(global.includes('overflow-wrap: anywhere'),'textos longos não vazam');
console.log('V82.1 TOASTS MÓVEIS: contratos aprovados.');
