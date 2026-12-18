const fs=require('fs');const path=require('path');let n=0;
const files=['src/app/page.module.css','src/app/globals.css','src/components/layout/header.module.css','src/components/layout/Footer.module.css','src/components/layout/MobileBottomNav.module.css','src/components/layout/MobileDrawerMenu.module.css','src/components/layout/VisualCampaignBanner.module.css','src/components/product/ProductPublicPage.module.css','src/components/ui/PrivacyBanner.module.css',...fs.readdirSync('src/components/home').filter(f=>f.endsWith('.css')).map(f=>path.join('src/components/home',f))];
for(const f of files){const s=fs.readFileSync(f,'utf8');
 const bad=[...s.matchAll(/font-size:\s*(\d*\.?\d+)px/g)].filter(m=>parseFloat(m[1])<12).map(m=>m[0]);
 const bad2=[...s.matchAll(/font:\s*(?:(?:italic|normal|bold|\d{3})\s+)*(\d*\.?\d+)px(?=\/|\s)/g)].filter(m=>parseFloat(m[1])<12).map(m=>m[0]);
 if(bad.length||bad2.length){console.error('FALHOU: texto menor que 12px em',f,[...bad,...bad2].slice(0,5));process.exit(1)}
 n++;console.log('OK A11Y texto >= 12px:',f)}
console.log(`A11Y-TEXTO — ${n} arquivos OK`);
