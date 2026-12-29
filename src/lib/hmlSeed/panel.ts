/** Leituras do Centro de Homologação: só rótulos e contagens; não grava, não envia e não mostra segredo. */
import type { Firestore } from 'firebase-admin/firestore';
import { trackingReadiness } from '@/lib/tracking/server';
import { isRelayEnabled } from '@/lib/integration/server/config';

/** Estado real do acompanhamento na homologação: só rótulos, nunca valores de configuração. */
function trackingPanel() {
  const state = trackingReadiness();
  return { state, note: state === 'off' ? 'Acompanhamento desligado nesta publicação.' : state === 'incomplete' ? 'Ligado, mas com configuração incompleta: o link não abre.' : 'Ligado e configurado. Isso não comprova um link emitido pelo Entregas.' };
}
/** Envio do Site ao Entregas, sem efeito de escrita: configuração, isolamento e o que está parado na fila. */
async function integrationPanel(db: Firestore) {
  const configured = Boolean(process.env.DFL_ENTREGAS_INTEGRATION_URL && process.env.DFL_INTEGRATION_SIGNING_SECRET);
  const outbox = db.collection('integration_outbox');
  const [pending, failed, dead, sent] = await Promise.all(['pending', 'failed', 'dead_letter', 'sent'].map(async (status) => (await outbox.where('status', '==', status).count().get()).data().count));
  return {
    configured, enabled: isRelayEnabled(), isolated: process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION === '1',
    automationAccess: Boolean(process.env.DFL_ENTREGAS_HML_BYPASS_SECRET?.trim()), queue: { pending, failed, dead, sent },
  };
}

export async function homologationPanels(db: Firestore) {
  return { tracking: trackingPanel(), integration: await integrationPanel(db) };
}
