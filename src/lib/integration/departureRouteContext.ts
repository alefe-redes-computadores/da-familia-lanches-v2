/** Deriva contexto somente de snapshot de saída persistido no intent.
 * Nunca consulta o estado mutável da rota, nunca cria novo evento.
 */
export function departureRouteContext(data: Record<string, unknown>) {
  if (data.source_event_type !== 'delivery.out_for_delivery') return {};
  const planned = data.planned_stop;
  const total = data.total_stops;
  const ahead = data.stops_ahead;
  if (typeof planned !== 'number' || !Number.isSafeInteger(planned) ||
      typeof total !== 'number' || !Number.isSafeInteger(total) ||
      typeof ahead !== 'number' || !Number.isSafeInteger(ahead) ||
      total < 1 || total > 40 || planned < 1 || planned > total ||
      ahead < 0 || ahead >= total || planned !== ahead + 1 ||
      (data.is_next_stop === true) !== (ahead === 0)) return {};
  return { planned_stop: planned, total_stops: total, pending_stop_rank: ahead + 1, first_stop: ahead === 0 };
}
