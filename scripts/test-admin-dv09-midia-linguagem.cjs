const fs=require('fs');const s=fs.readFileSync('src/components/admin/MediaCenterAdmin.tsx','utf8');let n=0;
const ok=(l,v)=>{if(!v){console.error('FALHOU:',l);process.exit(1)}n++;console.log('OK DV09:',l)};
ok('sem R2/GitHub/hash/rollback na tela',!/<span>R2:|<span>GitHub:|verificação de hash|rollback|redundância/.test(s));
ok('nada é apagado automaticamente',s.includes('nada é apagado automaticamente'));
ok('inventário parcial não afirma ausência',s.includes('não é possível afirmar ausência'));
ok('busca, filtros e revisão preservados',s.includes('Buscar nome ou chave')&&s.includes('Revisar')&&s.includes('Mostrar mais'));
ok('sem exclusão de arquivos',!/method:\s*["']DELETE|deleteObject|unlink/.test(s));
console.log(`DV09 — ${n} contratos OK`);
