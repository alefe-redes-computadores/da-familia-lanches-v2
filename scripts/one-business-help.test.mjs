import assert from 'node:assert/strict';
import {test} from 'node:test';
import {hasPublishedStoreAuthority,DEFAULT_STORE_SETTINGS} from '../src/lib/storeSchedule.ts';
import {resolveBusinessHelp} from '../src/lib/one/businessHelp.ts';
const now=Date.parse('2026-12-20T21:00:00Z');
const base={isOpen:true,confirmed:true,publicFactsConfirmed:true,mode:'auto',nextCloseLabel:'hoje às 23:15',publicSchedule:{timezone:'America/Sao_Paulo',exceptions:[],schedule:{}}};
test('only explicit operational intent, no product misinformation',()=>{
 for(const q of ['combo de natal','hambúrguer aberto','lanche para duas pessoas','fanta'])assert.equal(resolveBusinessHelp(q,base,now),null);
 assert.match(resolveBusinessHelp('Está aberto agora?',base,now).guidance,/23:15/);
 assert.match(resolveBusinessHelp('Que horas abre?',{...base,isOpen:false,nextOpenLabel:'amanhã às 18:00'},now).guidance,/amanhã às 18:00/);
 assert.match(resolveBusinessHelp('Está aberto agora?',{...base,mode:'platforms_pickup_only'},now).guidance,/retirada/);
});
test('fail closed: remote/default unavailable, explicit holidays and conflicts',()=>{
 for(const s of [{...base,confirmed:false},{...base,publicFactsConfirmed:false},{...base,publicSchedule:undefined}])assert.match(resolveBusinessHelp('Está aberto agora?',s,now).title,/não confirmado/);
 assert.match(resolveBusinessHelp('Vai abrir no Natal?',base,now).title,/não confirmado/);
 const ex={date:'2026-12-25',closed:false,open:'17:00',close:'23:00'};
 const withEx=xs=>({...base,publicSchedule:{...base.publicSchedule,exceptions:xs}});
 assert.match(resolveBusinessHelp('Vai abrir no Natal?',withEx([ex]),now).guidance,/25\/12\/2026.*17:00.*23:00/);
 assert.match(resolveBusinessHelp('Vai abrir no Natal?',withEx([{...ex,closed:true}]),now).guidance,/fechamento/);
 assert.match(resolveBusinessHelp('Vai abrir no Natal?',withEx([ex,{...ex,closed:true}]),now).title,/não confirmado/);
 assert.match(resolveBusinessHelp('Vai abrir no Natal?',withEx([{...ex,open:undefined}]),now).title,/não confirmado/);
 assert.match(resolveBusinessHelp('Qual a história da loja?',base,now).guidance,/Não tenho uma história/);
});

test('normalization defaults are not a confirmed published fact, even if document exists',()=>{
 for(const raw of [null,{}, {mode:'auto'}, {schedule:{sun:{enabled:true,open:'18:00',close:'22:00'}}},{mode:'platforms_pickup_only'}])assert.equal(hasPublishedStoreAuthority(raw),false);
 assert.equal(hasPublishedStoreAuthority(DEFAULT_STORE_SETTINGS),true);
 assert.equal(hasPublishedStoreAuthority({mode:'force_closed'}),true);
 assert.equal(hasPublishedStoreAuthority({isOpen:false}),true);
});
