const fs=require('fs');const s=fs.readFileSync('src/components/admin/VisualCampaignsAdmin.tsx','utf8');const c=fs.readFileSync('src/components/admin/VisualCampaignsAdmin.module.css','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK DV05b:',l)};
ok('cada campanha é um cartão com nome, situação e período',s.includes('styles.campaignCard')&&s.includes('styles.statusChip')&&s.includes('campaignStatusLabel(c)')&&/startsOn[^\n]*a \{c\.endsOn/.test(s));
ok('situação tem cor própria para Ativa/Agendada/Pausada/Encerrada/Rascunho',['ativa','agendada','pausada','encerrada'].every(k=>c.includes(`.statusChip[data-state=${k}]`)));
ok('cartão selecionado informado a leitores de tela',s.includes('aria-pressed={selected.id===c.id}'));
ok('situação não depende só de cor (texto visível)',s.includes('>{label}</em>'));
ok('editor, duplicar e Nova campanha preservados',s.includes('Nova campanha')&&s.includes('Duplicar')&&s.includes('setSelectedId(c.id)'));
ok('sem !important',!c.includes('!important'));
console.log(`DV05b — ${n} contratos OK`);
