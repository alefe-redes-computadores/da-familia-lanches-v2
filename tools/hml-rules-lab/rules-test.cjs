'use strict';
/** Prova das regras do Site contra o cenário de homologação (emulador, projeto demo — nada real). */
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const fs = require('node:fs');
(async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-dfl-hml', firestore: { rules: fs.readFileSync(process.env.RULES_FILE || 'firestore.rules', 'utf8'), host: '127.0.0.1', port: 8187 } });
  let n = 0; const ok = async (p, msg) => { await p; n++; console.log('ok  ', msg); };
  await env.withSecurityRulesDisabled(async ctx => { const db = ctx.firestore();
    await db.doc('Pedidos/HML-1001').set({ userId: 'cliente1', hmlSynthetic: true });
    await db.doc('Pedidos/HML-1002').set({ userId: 'cliente2', hmlSynthetic: true });
    await db.doc('settings/loja').set({ hmlSynthetic: true });
    await db.doc('Cupons/HML10').set({ hmlSynthetic: true });
    await db.doc('hml_test_accounts/uid1').set({ uid: 'uid1' });
    for (const c of ['public_materialized', 'tracking_rate_limits_v1', 'tracking_replay_nonces_v1']) await db.doc(c + '/pre1').set({ preexistente: true });
    await db.doc('Usuarios/cliente2').set({ nome: 'Fictício' }); });
  const anon = env.unauthenticatedContext().firestore();
  const cli = env.authenticatedContext('cliente1', { email: 'cliente@exemplo.invalid' }).firestore();
  const adm = env.authenticatedContext('adm', { email: 'alefejohsefe@gmail.com', email_verified: true }).firestore();
  // Positivos (acessos legítimos preservados)
  await ok(assertSucceeds(anon.doc('settings/loja').get()), 'anônimo lê settings (vitrine)');
  await ok(assertSucceeds(anon.doc('Cupons/HML10').get()), 'anônimo lê cupom por id');
  await ok(assertSucceeds(cli.doc('Pedidos/HML-1001').get()), 'cliente lê o próprio pedido');
  await ok(assertSucceeds(adm.doc('Pedidos/HML-1002').get()), 'admin lê qualquer pedido');
  await ok(assertSucceeds(adm.doc('settings/loja').set({ x: 1 }, { merge: true })), 'admin escreve settings');
  // Negativos (proteções)
  await ok(assertFails(anon.doc('settings/loja').set({ x: 1 })), 'anônimo não escreve settings');
  await ok(assertFails(cli.doc('Pedidos/HML-1002').get()), 'cliente não lê pedido de outro');
  await ok(assertFails(cli.doc('Pedidos/NOVO').set({ userId: 'cliente1' })), 'cliente não cria pedido direto');
  await ok(assertFails(adm.doc('Pedidos/NOVO').set({ userId: 'x' })), 'nem admin cria pedido pelo cliente');
  await ok(assertFails(anon.collection('Cupons').get()), 'anônimo não lista cupons');
  await ok(assertFails(cli.doc('hml_test_accounts/uid1').get()), 'cliente não lê registro de contas de teste');
  await ok(assertFails(adm.doc('hml_test_accounts/uid1').get()), 'nem admin lê o registro pelo navegador (somente servidor)');
  await ok(assertFails(adm.doc('hml_test_accounts/uid2').set({ uid: 'uid2' })), 'nem admin grava o registro pelo navegador');
  await ok(assertFails(cli.doc('tracking_grants_v1/x').get()), 'coleções do acompanhamento fechadas ao navegador');
  await ok(assertFails(adm.doc('qualquer_outra/x').get()), 'coleção desconhecida: negada (default deny)');
  // --- Complementos da comparação com a baseline DENY ALL (HML) ---
  const outro = env.authenticatedContext('cliente2', { email: 'outro@exemplo.invalid', email_verified: true }).firestore();
  const naoVerif = env.authenticatedContext('adm2', { email: 'alefejohsefe@gmail.com', email_verified: false }).firestore();
  const hml = (process.env.RULES_FILE || '').includes('hml');
  for (const c of ['public_materialized', 'tracking_rate_limits_v1', 'tracking_replay_nonces_v1']) {
    await ok(assertFails(anon.doc(c + '/pre1').get()), 'preexistente ' + c + ': anônimo negado');
    await ok(assertFails(cli.doc(c + '/pre1').get()), 'preexistente ' + c + ': cliente negado');
    await ok(assertFails(adm.doc(c + '/pre1').get()), 'preexistente ' + c + ': nem admin pelo navegador');
    await ok(assertFails(adm.doc(c + '/pre1').set({ x: 1 })), 'preexistente ' + c + ': escrita negada');
  }
  await ok(assertFails(cli.doc('Pedidos/HML-1001').update({ total: 0 })), 'cliente não altera o próprio pedido');
  await ok(assertFails(cli.doc('Pedidos/HML-1001').delete()), 'cliente não apaga pedido');
  await ok(assertFails(cli.doc('Usuarios/cliente2').get()), 'cliente não lê o cadastro de outro');
  await ok(assertSucceeds(outro.doc('Usuarios/cliente2').get()), 'cliente lê o próprio cadastro');
  await ok(assertFails(cli.doc('settings/loja').set({ x: 1 })), 'cliente não escreve settings');
  await ok(assertFails(cli.doc('Cupons/NOVO').set({ ativo: true })), 'cliente não cria cupom');
  await ok(assertFails(anon.collection('Pedidos').get()), 'anônimo não lista pedidos');
  await ok(assertFails(cli.collection('Pedidos').get()), 'cliente não lista todos os pedidos (consulta aberta)');
  if (hml) {
    await ok(assertFails(env.authenticatedContext('k', { email: 'kalebhstanley650@gmail.com', email_verified: true }).firestore().doc('settings/loja').set({ x: 1 })), 'HML: outros e-mails do Site NÃO são admin');
    await ok(assertFails(naoVerif.doc('settings/loja').set({ x: 1 })), 'HML: e-mail do dono sem verificação NÃO é admin');
  }
  // Admin SDK (regras desligadas) segue funcionando: independente das regras
  await env.withSecurityRulesDisabled(async ctx => { await assertSucceeds(ctx.firestore().doc('Pedidos/HML-ADMIN').set({ hmlSynthetic: true })); n++; console.log('ok   Admin SDK independe das regras'); });
  // Seed/reset usam o Admin SDK: ignoram regras; as regras não são o limite — o limite é o gate + marca hmlSynthetic.
  console.log(`RULES_OK ${n} verificações (positivas e negativas)`); await env.cleanup();
})().catch(e => { console.error('RULES_FALHOU', e.message); process.exit(1); });
