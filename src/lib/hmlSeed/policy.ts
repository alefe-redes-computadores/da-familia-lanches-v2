/** Seed/reset sintético exclusivo da homologação. Bloqueado por padrão (fail-closed). Sem imports de servidor: testável. */
export const HML_FIREBASE_PROJECT_ID = 'dfl-finance';           // Firebase de homologação (identificação positiva)
export const PRODUCTION_FIREBASE_PROJECT_IDS = ['da-familia-lanches'] as const;
export const HML_MARK = 'hmlSynthetic';
export const HML_SEED_VERSION = 1;
const PRODUCTIVE_ENV = /^(DFL_BOT_|DFL_MESSAGING_|DFL_MANUAL_MESSAGING_|DFL_SITE_TRACKING_AUTO_)|SUPABASE|WHATSAPP|STRIPE|MERCADO|ASAAS|PAGARME/i;
const OFF = new Set(['', '0', 'false', 'off']);

export type Gate = { allowed: true } | { allowed: false; reason: string };
/** Há alguma integração com efeito externo (mensageria, pagamento, banco de outro ambiente) configurada? */
export const hasProductiveIntegration = (env: Record<string, string | undefined>) =>
  Object.entries(env).some(([key, value]) => PRODUCTIVE_ENV.test(key) && !OFF.has(String(value ?? '').trim().toLowerCase()));
export function hmlSeedGate(env: Record<string, string | undefined>, adminProjectId: string | undefined): Gate {
  if (env.DFL_HML_SEED_ENABLED !== '1') return { allowed: false, reason: 'FLAG_OFF' };
  if (env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION == null || env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION === '') return { allowed: false, reason: 'NOT_HML_BUILD' };
  const client = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (client !== HML_FIREBASE_PROJECT_ID) return { allowed: false, reason: 'CLIENT_PROJECT_NOT_HML' };
  if (adminProjectId !== HML_FIREBASE_PROJECT_ID) return { allowed: false, reason: 'ADMIN_PROJECT_NOT_HML' };
  if ((PRODUCTION_FIREBASE_PROJECT_IDS as readonly string[]).includes(String(client)) || (PRODUCTION_FIREBASE_PROJECT_IDS as readonly string[]).includes(String(adminProjectId))) return { allowed: false, reason: 'PRODUCTION_PROJECT' };
  if (hasProductiveIntegration(env)) return { allowed: false, reason: 'PRODUCTIVE_INTEGRATION_CONFIGURED' };
  return { allowed: true };
}

/** Pedido criado na homologação é de teste por definição. A marca nasce no servidor; o navegador não a envia. */
export const isHmlOrderRuntime = (env: Record<string, string | undefined>) =>
  Boolean(env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION) && env.NEXT_PUBLIC_FIREBASE_PROJECT_ID === HML_FIREBASE_PROJECT_ID;

export type SeedDoc = { path: string; data: Record<string, unknown> };
const mark = (data: Record<string, unknown>) => ({ ...data, [HML_MARK]: true, hmlSeedVersion: HML_SEED_VERSION });
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Um cenário "futuro" não pode vencer no meio da homologação: a carga de 21/12 marcou 7 dias e o cupom passou a valer. */
export const FUTURE_COUPON_DAYS = 365;

/** Cupom de teste "futuro" que já começou (ou está para começar) volta a ser futuro. Só o fictício e intocado:
 * data escolhida no Admin grava `startsAt`, e essa escolha fica. Devolve o novo início em milissegundos, ou null. */
export function agedFutureCoupon(data: Record<string, unknown> | undefined, inicioMs: number | null, nowMs: number): number | null {
  if (data?.[HML_MARK] !== true || data.startsAt != null || inicioMs === null) return null;
  return inicioMs > nowMs + 30 * 86400000 ? null : nowMs + FUTURE_COUPON_DAYS * 86400000;
}

/** Documentos de configuração e promoções sintéticos. Cardápio, combos, adicionais e campanhas vêm do código do Site (fallback). */
export function buildConfigDocs(nowMs: number): SeedDoc[] {
  const day = 86400000;
  const open = (enabled = true) => ({ enabled, open: '10:00', close: '23:30' });
  const docs: SeedDoc[] = [
    { path: 'settings/loja', data: mark({ mode: 'force_open', timezone: 'America/Sao_Paulo', schedule: { sun: open(), mon: open(), tue: open(), wed: open(), thu: open(), fri: open(), sat: open() }, exceptions: [{ date: iso(nowMs + 14 * day), closed: true, label: 'Feriado fictício (HML)' }], testAllowedEmails: [] }) },
    { path: 'settings/commercial', data: mark({ freeDeliveryEnabled: true, globalMinimum: 60, neighborhoodMinimum: 30, freeNeighborhoods: ['Centro Teste'] }) },
    { path: 'settings/delivery', data: mark({ defaultFee: 6 }) },
    { path: 'settings/orderScheduling', data: mark({ enabled: true, intervalMinutes: 30, defaultCapacity: 3, leadMinutes: 30, enabledTimes: [], capacityByTime: {} }) },
    { path: 'TaxasDeEntrega/bairros/lista/tabela', data: mark({ data: [{ nome: 'Centro Teste', taxa: 0 }, { nome: 'Jardim Fictício', taxa: 5 }, { nome: 'Vila Exemplo', taxa: 8 }, { nome: 'Distrito Distante', taxa: 12 }] }) },
    { path: 'RecompensasConfig/loyalty', data: mark({ active: true, title: 'Fidelidade HML', description: 'A cada 3 pedidos você ganha 15% de desconto.', everyOrders: 3, discountType: 'percent', discountValue: 15, minOrder: 30, expiresDays: 30 }) },
  ];
  const coupon = (code: string, extra: Record<string, unknown>) => docs.push({ path: `Cupons/${code}`, data: mark({ ativo: true, tipo: 'percent', valor: 10, minOrder: 0, descricao: '', ...extra }) });
  coupon('HML10', { tipo: 'percent', valor: 10, minOrder: 40, descricao: '10% a partir de R$ 40 (HML)' });
  coupon('HML5OFF', { tipo: 'fixed', valor: 5, minOrder: 30, descricao: 'R$ 5 a partir de R$ 30 (HML)' });
  coupon('HMLINATIVO', { ativo: false, descricao: 'Cupom inativo (teste de erro)' });
  coupon('HMLEXPIRADO', { validade: { __ms: nowMs - day }, descricao: 'Cupom expirado (teste de erro)' });
  coupon('HMLFUTURO', { inicio: { __ms: nowMs + FUTURE_COUPON_DAYS * day }, descricao: 'Cupom que ainda não começou (teste de erro)' });
  return docs;
}

const STATUSES = ['Pendente', 'Em Produção', 'Pronto', 'Saiu para Entrega', 'Finalizado', 'Agendado', 'Cancelado'] as const;
/** Pedidos fictícios: modalidades, pagamentos e estados variados. Cada dono tem um nome só: a conta de teste
 * (ou o marcador) fica com os pedidos do "Cliente Fictício A"; os demais pertencem a outros marcadores e servem
 * para conferir que um cliente não vê pedido de outro. */
export function buildOrders(nowMs: number, customerUid: string): SeedDoc[] {
  // Mesmos campos e valores do pedido real do Site; outra grafia faria telas diferentes contarem de forma diferente.
  const items = [[{ name: 'Uai', quantity: 1, price: 24.99 }, { name: 'Coca-Cola 1L', quantity: 1, price: 9 }], [{ name: 'Combo Família', quantity: 1, price: 79.9 }], [{ name: 'Uai', quantity: 2, price: 24.99 }]];
  const modes = [['delivery', 'Pix'], ['pickup', 'Cartão'], ['delivery', 'Dinheiro'], ['pickup', 'Pix']] as const;
  // Agendado sempre nasce com data e horário (amanhã às 20:00, horário da loja), como o pedido real do Site.
  const tomorrow = new Date(nowMs - 3 * 3600000 + 86400000).toISOString().slice(0, 10);
  const schedule = { scheduledFor: `${tomorrow}T20:00:00-03:00`, scheduledLabel: `${tomorrow.slice(8)}/${tomorrow.slice(5, 7)} às 20:00`, isAgendamento: true };
  return Array.from({ length: 14 }, (_, i) => {
    const [tipoEntrega, metodoPagamento] = modes[i % modes.length];
    const itens = items[i % items.length];
    const subtotal = itens.reduce((s, x) => s + x.quantity * x.price, 0);
    const taxa = tipoEntrega === 'delivery' ? 5 : 0;
    const at = nowMs - i * 11 * 60000;
    // Posições pares (todos os estados aparecem nelas) são da conta de teste.
    const person = i % 2 === 0 ? 0 : 1 + ((i - 1) / 2) % 3;
    const letter = String.fromCharCode(65 + person);
    const userId = person === 0 ? customerUid : `hml-demo-customer-${letter.toLowerCase()}`;
    return { path: `Pedidos/HML-${1001 + i}`, data: mark({ sourceSystem: 'dfl_site', userId, userName: `Cliente Fictício ${letter}`, userPhone: `(00) 00000-00${String(10 + person)}`, userEmail: `cliente-${letter.toLowerCase()}@exemplo.invalid`, endereco: tipoEntrega === 'delivery' ? `Rua Fictícia, ${10 + i} - Jardim Fictício` : '', tipoEntrega, metodoPagamento, itens, subtotal, taxaEntrega: taxa, total: Math.round((subtotal + taxa) * 100) / 100, status: tipoEntrega === 'pickup' && STATUSES[i % STATUSES.length] === 'Saiu para Entrega' ? 'Pronto' : STATUSES[i % STATUSES.length], ...(STATUSES[i % STATUSES.length] === 'Agendado' ? schedule : {}), at }) };
  });
}
export const RESET_COLLECTIONS = ['Pedidos', 'Cupons'] as const;
export const RESET_DOC_PATHS = ['settings/loja', 'settings/commercial', 'settings/delivery', 'settings/orderScheduling', 'TaxasDeEntrega/bairros/lista/tabela', 'RecompensasConfig/loyalty'] as const;
export const FORBIDDEN_WRITE_PREFIXES = ['integration_', 'AdminPushDispatches', 'analytics_'] as const;
/** Desde quando a homologação grava a marca no pedido criado pela compra (publicação de 8b5067e). */
export const HML_ORDER_MARK_SINCE = Date.parse('2026-12-30T11:22:05Z');
/** De onde veio um registro sem a marca sintética. Só metadado: nunca nome, telefone, e-mail ou endereço. */
export function foreignOrigin(collection: string, id: string, data: Record<string, unknown>, testUids: ReadonlySet<string>) {
  const owner = String(data.userId ?? data.customerUid ?? data.uid ?? '');
  const origin = owner && testUids.has(owner) ? 'conta de teste registrada'
    : data.sourceSystem === 'dfl_site' ? (owner ? 'compra pelo Site com conta não registrada no ensaio' : 'compra pelo Site sem conta')
    : data.sourceSystem ? `sistema ${String(data.sourceSystem).slice(0, 20)}` : 'sem origem gravada';
  const at = (data.createdAt ?? data.data) as { toMillis?: () => number } | string | number | undefined;
  const millis = typeof at === 'object' && at?.toMillis ? at.toMillis() : Date.parse(String(at ?? '')) || Number(at) || 0;
  // Só explica, não remarca: compra de conta de teste anterior à marca. Depois dela, falta de marca é defeito.
  const beforeMark = collection === 'Pedidos' && data.sourceSystem === 'dfl_site' && testUids.has(owner) && millis > 0 && millis < HML_ORDER_MARK_SINCE;
  return { collection, beforeMark, ref: id.slice(-6).toUpperCase(), createdAt: millis ? new Date(millis).toISOString() : null, origin,
    whatsappConsent: data.whatsappNotificationsConsent === true };
}
export const validUid = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{6,128}$/.test(v);

export const HML_ACCOUNTS_COLLECTION = 'hml_test_accounts';
/** Etapa 1 (barata): só existe rota/painel se a flag e o build de homologação estiverem presentes. */
export const hmlBuildEnabled = (env: Record<string, string | undefined>) => env.DFL_HML_SEED_ENABLED === '1' && !!env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION;
export const maskEmail = (v: unknown) => { const [u = '', d = ''] = String(v ?? '').split('@'); return u ? `${u.slice(0, 2)}***@${d}` : ''; };
/** Reset de pedidos da jornada só para UID previamente cadastrado como conta de homologação. */
export const mayResetJourney = (uid: string, registered: ReadonlySet<string>) => registered.has(uid);
export const SCENARIOS = [
  { id: 'loja', label: 'Loja aberta e horários', path: 'settings/loja' },
  { id: 'entrega', label: 'Entrega, bairros e frete', path: 'TaxasDeEntrega/bairros/lista/tabela' },
  { id: 'comercial', label: 'Frete grátis e mínimos', path: 'settings/commercial' },
  { id: 'agendamento', label: 'Agendamento de pedidos', path: 'settings/orderScheduling' },
  { id: 'fidelidade', label: 'Fidelidade e benefícios', path: 'RecompensasConfig/loyalty' },
] as const;
