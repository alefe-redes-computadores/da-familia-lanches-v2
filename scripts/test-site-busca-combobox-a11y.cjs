const s=require('fs').readFileSync('src/app/HomeView.tsx','utf8');
const line=s.split('\n').find(l=>l.includes('ref={searchInputRef}')&&l.includes('<input'));
if(!line) throw new Error('campo de busca nao encontrado');
if(/aria-expanded=/.test(line)&&!/role="combobox"/.test(line)) throw new Error('aria-expanded num input exige role="combobox" (axe aria-allowed-attr)');
console.log('Busca do cardapio: combobox acessivel OK');
