/** R11: policy pure and fail-closed for commercial messaging via Site. */
export type R11Input = {
  eventType: string;
  sourceEventType: string;
  phone: string;
  order: Record<string, unknown>;
  env: Record<string, string | undefined>;
};
const normalizeR11Phone = (p: string) => p.trim().replace(/\D/g, "");
const validPhone = (p: string) => /^55[1-9]\d{9,10}$/.test(normalizeR11Phone(p));
// Intent legado pode usar nacional ou E.164. Comparar apenas DDD + número
// equivalentes; jamais reendereçar um evento antigo a outro destinatário.
const comparableRecipient = (v: unknown): string => {
  const d=String(v ?? '').replace(/\D/g,'');
  if (/^55[1-9]\d{9,10}$/.test(d)) return d;
  return /^[1-9]\d{9,10}$/.test(d) ? '55'+d : '';
};
export function r85RecipientMismatch(phone:string,order:Record<string,unknown>): boolean {
  const snapshot=order.customerSnapshot;
  const c=snapshot && typeof snapshot==='object'&&!Array.isArray(snapshot) ? snapshot as Record<string,unknown> : {};
  const current=String(c.phoneE164 || c.phone || order.userPhone || '').trim();
  // Histórico sem snapshot/contato continua sujeito aos gates existentes.
  // Snapshot explícito sem destinatário válido nunca autoriza mensagem antiga.
  if(!current) return Boolean(snapshot);
  const a=comparableRecipient(phone),b=comparableRecipient(current);
  return !a || !b || a!==b;
}
const terminal = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** Correções não reativam intenção criada para um contato/consentimento anterior. */
export function r85ContactIntentIsStale(data:Record<string,unknown>,order:Record<string,unknown>):boolean{
  if(data.site_recovery_v1===true && (!order.siteConsentRevision||order.siteConsentRevision!==data.site_consent_revision))return true;
  // A new authorization cannot revive intents emitted before that consent.
  if(typeof order.siteConsentRevision==='string' && typeof order.whatsappNotificationsConsentAt==='string'){
    const consent=Date.parse(order.whatsappNotificationsConsentAt),event=Date.parse(String(data.source_event_occurred_at||data.created_at||''));
    if(!Number.isFinite(consent)||!Number.isFinite(event)||event<consent)return true;
  }
  if(typeof order.contactCorrectedAt!=='string')return false;
  const corrected=Date.parse(order.contactCorrectedAt);
  const occurred=Date.parse(String(data.source_event_occurred_at||data.created_at||''));
  return !Number.isFinite(corrected)||!Number.isFinite(occurred)||occurred<=corrected;
}
export function r11SiteMessageGate({eventType,sourceEventType,phone,order,env}:R11Input): string | null {
  // Site remains the sole sender. A persisted reverse pickup-ready transition
  // may authorize its commercial template, never a logistics notification.
  const mode = order.tipoEntrega === 'pickup' ? 'pickup' : 'delivery';
  if (sourceEventType === 'delivery.pickup_ready' &&
      (mode !== 'pickup' || eventType !== 'order.ready' || terminal(order.status) !== 'pronto')) return 'pickup_ready_site_authority';
  if(eventType==='order.pickup_completed'&&(env.DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED!=='true'||mode!=='pickup'||terminal(order.status)!=='finalizado'))return 'pickup_completion_off_or_invalid';
  if (mode === 'pickup' && eventType.startsWith('delivery.')) return 'pickup_logistics_suppressed';
  if (mode === 'delivery' && eventType === 'delivery.completed' && sourceEventType === 'order.updated') return 'site_delivery_completion_suppressed';
  const st = terminal(order.status);
  const pixApproved=eventType==='order.payment_confirmed'&&sourceEventType==='order.payment_confirmed'&&env.DFL_BOT_PIX_CONFIRMATION_V2_ENABLED==='true'&&order.sourceSystem==='dfl_site'&&terminal(order.metodoPagamento)==='pix'&&!/cancel|reembols|devolv/.test(st)&&(order.isPaid===true||order.pago===true||['paid','pago','approved','aprovado','confirmed','confirmado'].includes(terminal(order.paymentStatus||order.statusPagamento)))&&order.dflPixNotifyRequested===true;
  if(eventType==='order.payment_confirmed'&&!pixApproved)return 'pix_confirmation_off_or_invalid';
  if(eventType==='order.pix_copied'&&(env.DFL_BOT_PIX_COPIED_ENABLED!=='true'||sourceEventType!=='order.pix_key_copied'||terminal(order.metodoPagamento)!=='pix'||order.isPaid===true||order.pago===true))return 'pix_copied_off_or_invalid';
  if ((st === 'cancelado' || st === 'finalizado') && (eventType === 'order.production' || eventType === 'order.ready')) return 'obsolete_commercial_stage';
  if (env.DFL_MESSAGING_R11_SITE_ENABLED !== 'true') return 'r11_site_gate_off';
  if (env.DFL_MESSAGING_R11_KILL_SWITCH !== 'false') return 'r11_kill_switch';
  if (order.whatsappNotificationsConsent !== true || typeof order.whatsappNotificationsConsentAt !== 'string' || !Number.isFinite(Date.parse(order.whatsappNotificationsConsentAt))) return 'explicit_consent_missing';
  if (order.whatsappNotificationsOptOut === true || order.whatsappOptOut === true || order.messagingOptOut === true || Boolean(order.whatsappNotificationsConsentRevokedAt)) return 'explicit_consent_missing';
  if (!validPhone(phone)) return 'invalid_phone';
  if (r85RecipientMismatch(phone,order)) return 'recipient_changed_review_required';
  const phones=(env.DFL_MESSAGING_R11_APPROVED_PHONES_E164||'').split(',').map(v=>v.trim()).filter(Boolean);
  const scope=env.DFL_MESSAGING_R11_SCOPE || 'canary';
  if (scope === 'consented_customers') {
    if (env.DFL_MESSAGING_R11_ROLLOUT_APPROVED !== 'true') return 'rollout_not_approved';
  } else if (scope === 'canary') {
    if (!phones.length || phones.length > 12 || new Set(phones).size !== phones.length || phones.some(v=>!validPhone(v)) || !phones.includes(normalizeR11Phone(phone))) return 'not_in_approved_pilot';
  } else return 'invalid_rollout_scope';
  // An approved template catalog must be verified externally before enabling this flag.
  // This event allowlist is an *additional* gate, not proof of provider approval.
  const events=(env.DFL_MESSAGING_R11_APPROVED_EVENTS||'').split(',').map(v=>v.trim()).filter(Boolean);
  // R40 P0: gate adicional SOMENTE para cancelamento efetivo, vindo de order.updated.
  // Nao modifica nem substitui a lista sensivel APPROVED_EVENTS e nao pula R11/R24.
  const cancellationExtraApproved = eventType === 'order.cancelled' &&
    sourceEventType === 'order.updated' && st === 'cancelado' &&
    env.DFL_MESSAGING_R11_CANCEL_ENABLED === 'true';
  // Pix copiado: ja validado acima (flag propria, pix, nao pago). Segue o mesmo padrao do Pix confirmado:
  // nao depende da lista sensivel APPROVED_EVENTS; consentimento, kill switch e piloto continuam valendo.
  const pixCopiedApproved = eventType === 'order.pix_copied' && sourceEventType === 'order.pix_key_copied' && env.DFL_BOT_PIX_COPIED_ENABLED === 'true';
  if (!events.includes(eventType) && !cancellationExtraApproved && !pixApproved && !pixCopiedApproved) return 'template_event_not_enabled';
  // Aviso automático de entrega não concluída: desligado até a homologação (chave própria).
  if (eventType === 'delivery.failed' && env.DFL_BOT_DELIVERY_FAILED_ENABLED !== 'true') return 'delivery_failed_off';
  return null;
}
