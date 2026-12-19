const fs=require('fs');
const s=fs.readFileSync('src/components/admin/FirestoreBudgetAdmin.tsx','utf8');
if(/\} eventos</.test(s)||/\{entry\.events\} eventos/.test(s)) throw new Error('plural fixo "eventos": 1 evento deve ficar no singular');
if(!s.includes('totalEvents === 1 ? "evento" : "eventos"')) throw new Error('singular/plural do total ausente');
if(!s.includes('entry.events === 1 ? "evento" : "eventos"')) throw new Error('singular/plural por fonte ausente');
console.log('Saude da operacao: singular/plural de eventos OK');
