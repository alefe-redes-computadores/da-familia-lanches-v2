const fs=require('fs');
const files=['src/app/globals.css','src/components/ui/PlatformPickupNotice.module.css','src/components/layout/Footer.module.css','src/components/tracking/TrackingExperience.module.css'];
for(const f of files){const s=fs.readFileSync(f,'utf8');
 if(/#(cbb2ff|c5a7ff|b795ff|8e62e0|d6c3ff|211a31|7660a6|8964d4)/i.test(s)) throw new Error('roxo antigo do Keeta voltou em '+f);}
if(!/--dfl-brand-keeta:#ffd100/.test(fs.readFileSync(files[0],'utf8'))) throw new Error('cor da marca Keeta (amarelo #ffd100) ausente');
console.log('Keeta na cor amarela da marca: OK');
