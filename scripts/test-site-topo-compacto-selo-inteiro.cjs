const s=require('fs').readFileSync('src/components/layout/header.module.css','utf8');
// VF55: no topo compacto o selo fica inteiro (não encolhe) e a situação da loja continua visível abaixo dele.
if(!s.includes('.header[data-compact="true"] .brandBlock{flex:0 0 auto')) throw new Error('o selo do topo compacto pode voltar a ser espremido');
if(!s.includes('.header[data-compact="true"] .compactStatus{display:block')) throw new Error('topo compacto perdeu a situação da loja');
console.log('Topo compacto: selo inteiro e situação visível OK');
