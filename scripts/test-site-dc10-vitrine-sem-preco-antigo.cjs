/** DC10: a vitrine de ofertas nao mostra lista de reserva do codigo (precos antigos) antes do cardapio e da campanha reais. */
const fs=require('fs');let n=0;const ok=(t,v)=>{if(!v){console.error('FALHOU:',t);process.exit(1)}n++;console.log('OK DC10:',t)};
const pg=fs.readFileSync('src/app/page.tsx','utf8'),pv=fs.readFileSync('src/components/layout/VisualCampaignProvider.tsx','utf8'),css=fs.readFileSync('src/app/page.module.css','utf8');
ok('ofertas só entram com cardápio real carregado e campanha definida',pg.includes('const offersConfirmed=!catalogLoading&&(campaignSettled||campaignWaitOver);')&&pg.includes('if(!offersConfirmed)return [];'));
ok('limite de 5 s: ofertas nunca ficam escondidas se a campanha demorar',pg.includes('setCampaignWaitOver(true),5000'));
ok('se a consulta da campanha falhar, ela é dada como definida (sem campanha)',pv.includes('catch{clearStale();setSettled(true);}'));
ok('espaço reservado enquanto espera, escondido de leitor de tela',pg.includes('!offersConfirmed && <div className={styles.offersReserve} aria-hidden="true" data-testid="offers-reserve" />'));
ok('alturas reservadas por faixa de tela (450/400/360 px)',css.includes('.offersReserve{margin:4px 0 18px;border-radius:23px;background:#19191b;min-height:360px}')&&css.includes('min-height:400px')&&css.includes('min-height:450px'));
ok('ofertas reais continuam com o mesmo bloco e id',pg.includes('id="dfl-family-offers"')&&pg.includes('showcaseProducts.length > 0 && ('));
console.log(`DC10 — ${n} contratos OK`);
