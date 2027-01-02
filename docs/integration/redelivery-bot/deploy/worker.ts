// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
)

// Controlled promotion: HOLD by default. Only explicitly authorized synthetic
// order IDs and the owner's exact E.164 number can enter the queue in CANARY.
const ROLLOUT = Deno.env.get("DFL_BOT_ROLLOUT_MODE") || "hold"
const CANARY_PHONE = Deno.env.get("DFL_BOT_CANARY_PHONE") || ""
const CANARY_IDS = (Deno.env.get("DFL_BOT_CANARY_ORDER_IDS") || "").split(",").map(x=>x.trim()).filter(Boolean)
const CANARY = ROLLOUT === "canary" && /^\+[1-9]\d{7,14}$/.test(CANARY_PHONE) &&
  CANARY_IDS.length > 0 && CANARY_IDS.length <= 20 && CANARY_IDS.every(x=>/^(?:entregas:)?[A-Za-z0-9_-]{8,90}$/.test(x))
const GENERAL = ROLLOUT === "general" && Deno.env.get("DFL_BOT_GENERAL_RELEASE") === "true"
const ACTIVE = Deno.env.get("DFL_MESSAGING_ACTIVE") === "true" && (CANARY || GENERAL)
function canaryScope(q:any) {
  return CANARY ? q.eq("customer_phone", CANARY_PHONE.slice(1)).in("order_id", CANARY_IDS) : q
}
function rolloutAllows(row:Record<string,unknown>) {
  return ACTIVE && (GENERAL || (CANARY && row.customer_phone===CANARY_PHONE.slice(1) && CANARY_IDS.includes(String(row.order_id))))
}
const PICKUP_ADDRESS = "Rua Lázaro Martins Marciel, 164\nJardim Quebec"
const PICKUP_MAP = "https://maps.app.goo.gl/LcKLBXFwgisFhmaa6"
// Mesma chave Pix que o Site já mostra ao cliente (src/lib/businessContact.ts).
const PIX_KEY = Deno.env.get("DFL_PIX_KEY_PUBLIC") || "34997178336"

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  })
}

function safeEqual(a: string, b: string) {
  const aa = new TextEncoder().encode(a)
  const bb = new TextEncoder().encode(b)
  if (aa.length !== bb.length) return false
  let diff = 0
  for (let i = 0; i < aa.length; i++) diff |= aa[i] ^ bb[i]
  return diff === 0
}

function authorized(req: Request) {
  const expected = Deno.env.get("DFL_MESSAGING_WORKER_TOKEN") || ""
  const supplied = req.headers.get("x-dfl-messaging-worker-token") || ""
  return Boolean(expected && supplied && safeEqual(expected, supplied))
}

function money(value: unknown) {
  const n = Number(value || 0)
  return Number.isFinite(n)
    ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : ""
}

function rawText(value: unknown) {
  return String(value ?? "").trim()
}

function safeMd(value: unknown) {
  return rawText(value).replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim()
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function bool(value: unknown) {
  return value === true || value === "true" || value === 1 || value === "1"
}

function shortId(payload: Record<string, unknown>, orderId?: string | null) {
  // Only a proven commercial number may be shown. Technical ids (UUIDs,
  // delivery_id, order_id of manual orders) are never used as a substitute.
  void orderId
  const raw = rawText(payload.order_number || payload.orderNumber)
  return raw ? raw.replace(/^#/, "").slice(-8).toUpperCase() : ""
}

function ref(id: string) { return id ? ` #${id}` : "" }

function customer(payload: Record<string, unknown>, fallback?: string | null) {
  return safeMd(payload.customer_name || payload.customerName || payload.name || fallback)
}

function itemEmoji(item: Record<string, unknown>) {
  const hay = safeMd(item.category || item.categoria || item.type || item.tipo || item.name || item.nome).toLowerCase()
  if (/bebida|refri|refrigerante|suco|coca|fanta|kuat|del valle|agua/.test(hay)) return " 🥤"
  if (/hamb|burger|lanche|x-/.test(hay)) return " 🍔"
  if (/combo/.test(hay)) return " 🍔"
  return ""
}

function itemLines(payload: Record<string, unknown>) {
  const source = Array.isArray(payload.items) ? payload.items : []
  const groups=new Map<string,{name:string;qty:number;emoji:string;price:number;addons:string[];obs:string}>()
  for (const value of source) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue
    const item = value as Record<string, unknown>
    const originalName = safeMd(item.name || item.nome)
    const name = originalName.replace(/^\d+\s*x\s*/i, "").replace(/\bCOCA[- ]COLA\b/gi,"COCA").replace(/(\d)\s*L\b/gi,"$1L")
    if (!name) continue
    const qty = Math.max(1, Math.trunc(Number(item.quantity ?? item.qtd ?? /^([0-9]+)\s*x\s*/i.exec(originalName)?.[1] ?? 1) || 1))
    const unit = Number(item.unitPrice ?? item.unit_price ?? item.price ?? item.preco)
    const line = Number(item.lineTotal ?? item.line_total)
    const price = Number.isFinite(line) && line > 0 ? line : Number.isFinite(unit) && unit >= 0 ? unit * qty : NaN
    const raw = Array.isArray(item.selectedAddons) ? item.selectedAddons : Array.isArray(item.selected_addons) ? item.selected_addons : []
    const addons = raw.flatMap((a:unknown)=>{const n=typeof a==="string"?safeMd(a):safeMd(record(a).name||record(a).nome);return n?[n]:[]})
    const obs=safeMd(item.observation||item.observacao)
    // Preserve different modifiers and observations. Identical lines become a
    // single quantity/price total, never disappear or multiply combo components.
    const emoji=itemEmoji(item)
    const key=JSON.stringify([name.toLocaleLowerCase("pt-BR"),emoji,addons,obs,Number.isFinite(price)])
    const known=groups.get(key)
    if(known){known.qty+=qty;known.price+=price}
    else groups.set(key,{name,qty,emoji,price,addons,obs})
  }
  return [...groups.values()].flatMap(item=>[
    `• *${item.qty}x ${item.name}*${item.emoji}${Number.isFinite(item.price)?` — ${money(item.price)}`:""}`,
    ...(item.addons.length?[`  + ${item.addons.join(", ")}`]:[]),
    ...(item.obs?[`  Obs.: ${item.obs}`]:[]),
  ])
}

function fulfillment(payload: Record<string, unknown>) {
  const mode=rawText(payload.fulfillment_mode || payload.fulfillment)
  return mode === "pickup" || payload.pickup === true ? "pickup" : mode==="external_delivery"?"external_delivery":"delivery"
}

function addressLines(payload: Record<string, unknown>) {
  if(typeof payload.address==="string")return [safeMd(payload.address)].filter(Boolean)
  const a = record(payload.address)
  const street = safeMd(a.street)
  const number = safeMd(a.number)
  const district = safeMd(a.district)
  const complement = safeMd(a.complement)
  const first = [street, number].filter(Boolean).join(", ")
  return [first, district, complement].filter(Boolean)
}

function pixConfirmationValid(source:string,type:string,orderId:string,p:Record<string,unknown>){
 if(type!=="order.payment_confirmed")return false
 const at=Date.parse(String(p.pix_confirmed_at||""))
 const total=Number(p.total)
 return (source==="site"&&/^[A-Za-z0-9_-]{8,160}$/.test(orderId)&&p.source_event_type==="order.payment_confirmed"||source==="manual"&&/^entregas:dfl-[A-Za-z0-9-]{12,120}$/.test(orderId)&&p.delivery_id===orderId.slice(9)&&p.manual_messaging_opt_in_v1===true&&p.notify_whatsapp===true)&&
   p.pix_confirmation_v1===true&&p.source_event_occurred_at===p.pix_confirmed_at&&
   p.payment_method==="pix"&&p.is_paid===true&&p.payment_status==="paid"&&
   (p.fulfillment_mode==="delivery"||p.fulfillment_mode==="pickup")&&typeof p.total==="number"&&Number.isFinite(total)&&total>0&&total<100000&&Number.isFinite(at)&&at<=Date.now()+30000
}

function paymentMethod(payload: Record<string, unknown>) {
  return rawText(payload.payment_method || payload.paymentMethod).toLowerCase()
}

function paid(payload: Record<string, unknown>) {
  const state = rawText(payload.payment_status || payload.paymentStatus || payload.payment_state || payload.paymentState).toLowerCase()
  return bool(payload.is_paid ?? payload.isPaid ?? payload.paid) || ["paid","pago","approved","aprovado","confirmed","confirmado"].includes(state)
}

function paymentBlock(payload: Record<string, unknown>) {
  const method = paymentMethod(payload)
  const isPaid = paid(payload)
  const mode = fulfillment(payload)
  const changeFor = Number(payload.change_for ?? payload.changeFor)
  const total = Number(payload.total ?? 0)

  if (mode==="external_delivery") return method?[`💳 *Pagamento:* ${safeMd(payload.payment_method||payload.paymentMethod)}${isPaid?" · pago ✅":" · conforme plataforma"}`]:[]
  if (method.includes("dinheiro") || method.includes("cash")) {
    if (isPaid) return ["💵 *Pagamento:* Dinheiro · pago ✅"]
    if (Number.isFinite(changeFor) && changeFor > 0) {
      const change = Number.isFinite(total) ? Math.max(0, changeFor - total) : 0
      return [
        "💵 *Pagamento:* Dinheiro",
        `🔁 *Troco para:* ${money(changeFor)}${change > 0 ? ` _(troco estimado: ${money(change)}; confirme disponibilidade)_` : ""}`,
      ]
    }
    return ["💵 *Pagamento:* Dinheiro"]
  }

  if (method.includes("pix")) {
    if (isPaid) return ["📱 *Pagamento:* Pix · pago ✅"]
    return mode === "pickup"
      ? ["📱 *Pagamento:* Pix · pague ao retirar", "_Geramos o QR Code na maquininha na hora._"]
      : ["📱 *Pagamento:* Pix na entrega", "_O motoboy gera o QR Code na maquininha, é só escanear e pagar._"]
  }

  if (method.includes("cart") || method.includes("credito") || method.includes("débito") || method.includes("debito")) {
    if (isPaid) return ["💳 *Pagamento:* Cartão · pago ✅"]
    return mode === "pickup"
      ? ["💳 *Pagamento:* Cartão · pague ao retirar"]
      : ["💳 *Pagamento:* Cartão na entrega", "_O motoboy leva a maquininha._"]
  }

  return method ? [`💳 *Pagamento:* ${safeMd(payload.payment_method || payload.paymentMethod)}`] : []
}

function scheduleText(payload: Record<string, unknown>) {
  const raw = rawText(payload.scheduled_for || payload.scheduledFor || payload.schedule_at || payload.scheduleAt)
  if (!raw) return ""
  const date = new Date(raw)
  if (!Number.isFinite(date.getTime())) return ""
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(date)
  const get = (t: string) => parts.find(x => x.type === t)?.value || ""
  const targetDate = `${get("year")}-${get("month")}-${get("day")}`
  const nowParts = new Intl.DateTimeFormat("en-CA", { timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit" }).formatToParts(new Date())
  const ng = (t:string) => nowParts.find(x=>x.type===t)?.value || ""
  const today = `${ng("year")}-${ng("month")}-${ng("day")}`
  const tomorrowDate = new Date(new Date(`${today}T12:00:00-03:00`).getTime() + 86400000)
  const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit" }).format(tomorrowDate)
  const dayLabel = targetDate === today ? "hoje" : targetDate === tomorrow ? "amanhã" : `${get("day")}/${get("month")}`
  const minute = get("minute")
  const time = minute === "00" ? `${get("hour")}h` : `${get("hour")}h${minute}`
  return `${dayLabel} às *${time}*`
}

function receiptMessage(payload: Record<string, unknown>, orderId?: string | null, customerName?: string | null) {
  const id = shortId(payload, orderId)
  const name = customer(payload, customerName)
  const mode = fulfillment(payload)
  const scheduled = bool(payload.scheduled || payload.is_scheduled || payload.isAgendamento) || Boolean(scheduleText(payload))
  const lines = [
    scheduled ? `⏰ *Pedido${ref(id)} agendado!*` : `🍔 *Pedido${ref(id)} recebido!*`,
    "",
    name ? `Olá, *${name}*! Seu pedido foi ${scheduled ? "agendado" : "recebido"} com sucesso.` : `Seu pedido foi ${scheduled ? "agendado" : "recebido"} com sucesso.`,
  ]

  const when = scheduleText(payload)
  if (scheduled && when) {
    lines.push("", `⏰ *Agendado para:* ${when}`)
    lines.push(mode === "pickup"
      ? "⚠️ _O horário é aproximado. Não garantimos que fique pronto em ponto, mas vamos chegar o mais perto possível dele._"
      : "⚠️ _O horário é aproximado. Não garantimos que seja em ponto, mas vamos chegar o mais perto possível dele._")
  }

  const items = itemLines(payload)
  if (items.length) lines.push("", "🧾 *Seu pedido*", "", ...items)
  // R84: recibo manual usa descrição livre APENAS quando não há itens estruturados.
  // Não repetir informação já enviada no bloco de itens e não tocar pedidos do Site.
  else if (String(orderId || "").startsWith("entregas:")) {
    const description = safeMd(payload.order_description)
    if (description) lines.push("", "🧾 *Seu pedido*", "", "• " + description.slice(0, 180))
  }
  // Observação do pedido manual, nunca observação do histórico do cliente.
  const note = safeMd(payload.observation)
  if (note && !items.some(line=>line.trim()===`Obs.: ${note}`)) lines.push("", "📝 *Observação do pedido:* " + note.slice(0, 260))

  if (mode === "pickup") {
    lines.push("", "🏪 *Retirada*", PICKUP_ADDRESS, "", "🧭 *Venha pelo GPS:*", PICKUP_MAP)
  } else {
    const address = addressLines(payload)
    if (address.length) lines.push("", "📍 *Entrega*", ...address.map((l,i)=>i===0?`*${l}*`:l))
  }

  const payment = paymentBlock(payload)
  if (payment.length) lines.push("", ...payment)

  const fee = Number(payload.delivery_fee ?? payload.deliveryFee)
  lines.push("")
  if (mode === "delivery" && Number.isFinite(fee) && fee > 0) lines.push(`🛵 *Entrega:* ${money(fee)}`)

  const total = payload.total ?? payload.order_total ?? payload.orderTotal
  if (total != null) lines.push(`💰 *Total: ${money(total)}*`)

  // Pedido cadastrado no Entregas com Pix ainda não pago: oferece antecipar o pagamento
  // (o Entregas não sabe se o cliente copiou a chave, então a oferta vai no recibo).
  if (String(orderId || "").startsWith("entregas:") && (mode === "delivery" || mode === "pickup") &&
      paymentMethod(payload).includes("pix") && !paid(payload) && Number(total) > 0) {
    lines.push("",
      "⚡ *Quer antecipar o pagamento?*",
      "Faça o Pix agora e envie o comprovante por aqui:",
      `🔑 *Chave Pix (celular):* ${PIX_KEY}`,
      `💰 *Valor:* ${money(total)}`,
      mode === "pickup"
        ? "_Se preferir, você também pode pagar na retirada._"
        : "_Se preferir, você também pode pagar na entrega._")
  }

  lines.push("", mode === "pickup"
    ? "_Avisaremos quando estiver pronto para retirada._ 🔔"
    : scheduled ? "_Ele entra em produção perto do horário agendado. Avisaremos você sobre as próximas etapas._ ❤️" : "_Avisaremos você sobre as próximas etapas do seu pedido._ ❤️")

  return lines.join("\n")
}

// Retentativa (D03): textos aprovados pelo proprietário em 26/12/2026. Desligada até autorização.
const REDELIVERY_EVENTS = new Set(["order.redelivery_requested","order.redelivery_fee_accepted","delivery.redelivery_decided","delivery.redelivery_fee_settled"])
const redeliveryOn = () => Deno.env.get("DFL_BOT_REDELIVERY_ENABLED") === "true"
const REDELIVERY_TEXT: Record<string, { event: string; fee: boolean; text: (order: string, value: string) => string }> = {
  requested: { event: "order.redelivery_requested", fee: false, text: (o) => `Olá! Recebemos sua solicitação de nova entrega do pedido #${o}. Vamos conferir e avisaremos por aqui assim que tivermos uma resposta.` },
  fee_informed: { event: "delivery.redelivery_decided", fee: true, text: (o, v) => `Podemos realizar uma nova entrega do seu pedido #${o} com uma taxa de ${v}. Acesse Meus pedidos para conferir e aceitar a proposta.` },
  confirmed_free: { event: "delivery.redelivery_decided", fee: false, text: (o) => `Tudo certo! A nova entrega do seu pedido #${o} foi aprovada sem custo adicional. Avisaremos quando sair para entrega. ❤️` },
  declined: { event: "delivery.redelivery_decided", fee: false, text: (o) => `No momento, não conseguimos aprovar uma nova entrega do pedido #${o}. Caso precise de ajuda, fale com nossa equipe de atendimento.` },
  fee_accepted: { event: "order.redelivery_fee_accepted", fee: true, text: (o, v) => `Recebemos seu aceite da taxa de ${v} para a nova entrega do pedido #${o}.` },
  fee_paid: { event: "delivery.redelivery_fee_settled", fee: true, text: (o, v) => `Pagamento da taxa de ${v} confirmado para a nova entrega do pedido #${o}. Obrigado!` },
}
/** Sem número, sem valor exigido ou com momento trocado não há texto: a fila vai para conferência. */
function redeliveryText(eventType: string, payload: Record<string, unknown>, id: string): string {
  const notice = record(payload.redelivery_notice), model = REDELIVERY_TEXT[String(notice.moment)]
  const cents = Number(notice.fee_cents ?? 0)
  if (!model || model.event !== eventType || !id || (model.fee && !(Number.isInteger(cents) && cents > 0))) return ""
  return model.text(id, `R$ ${(cents / 100).toFixed(2).replace(".", ",")}`)
}

// CP03/CP07: a mensagem da campanha vem pronta do Site, fixada no aviso; vai ao fim e nunca substitui o operacional.
function withCampaign(text: string, payload: Record<string, unknown>) {
  const note = record(payload.campaign_message)
  const extra = typeof note.text === "string" ? safeMd(note.text.replace(/<[^>]*>/g, "")).slice(0, 280) : ""
  return text.trim() && extra ? `${text}\n\n${extra}` : text
}

function render(template: string, payload: Record<string, unknown>, orderId?: string | null, customerName?: string | null) {
  const id = shortId(payload, orderId)
  const name = customer(payload, customerName)
  const mode = fulfillment(payload)
  const nameLead = name ? `*${name}*, ` : ""
  const total = payload.total ?? payload.order_total ?? payload.orderTotal

  if(mode==="pickup"&&template.startsWith("delivery."))return ""
  if(mode==="external_delivery"&&!["order.production","order.ready"].includes(template))return ""
  if(template==="order.pickup_completed"&&mode!=="pickup")return ""
  switch (template) {
    case "order.payment_confirmed":
      if(!paid(payload)||paymentMethod(payload)!=="pix"||!(Number(total)>0))return ""
      return [
        "✅ *Pagamento confirmado!*","",
        id?`O pagamento do seu pedido #${id} foi confirmado.`:"O pagamento do seu pedido foi confirmado.","",
        "📱 *Forma de pagamento:* Pix",
        "💰 *Valor recebido:* "+money(total),"",
        mode==="pickup"?"Não será necessário realizar outro pagamento na retirada.":"Não será necessário realizar outro pagamento na entrega.","",
        name?`Obrigado pela preferência, *${name}*! ❤️`:"Obrigado pela preferência! ❤️",
      ].join("\n")

    case "order.pix_copied": {
      // Copy is interaction, never financial confirmation. Only an unpaid Pix order qualifies.
      if(paid(payload)||paymentMethod(payload)!=="pix"||!(Number(total)>0))return ""
      return [
        "📱 *Antecipe seu pagamento*","",
        "Você pode concluir o pagamento utilizando o Pix que acabou de copiar.","",
        "💰 *Valor do pedido:* "+money(total),"",
        "Após realizar o pagamento, envie o comprovante por aqui.","",
        mode==="pickup"
          ? "Assim que o recebimento for confirmado, seu pedido será atualizado e não será necessário pagar novamente na retirada."
          : "Assim que o recebimento for confirmado, seu pedido será atualizado e não será necessário pagar novamente na entrega.","",
        mode==="pickup"?"_Se preferir, você também pode pagar na retirada._":"_Se preferir, você também pode pagar na entrega._",
      ].join("\n")
    }

    case "order.created":
      return receiptMessage(payload, orderId, customerName)

    case "order.production":
      return [
        `👨‍🍳 *Seu pedido${ref(id)} está em produção!*`,
        "",
        name ? `*${name}*, nossa equipe já começou a preparar seu pedido.` : "Nossa equipe já começou a preparar seu pedido.",
        "",
        mode === "pickup"
          ? "_Avisaremos assim que estiver pronto para retirada!_ 🔔"
          : mode==="external_delivery"?"_Avisaremos assim que estiver pronto!_":"_Avisaremos assim que estiver pronto e quando sair para entrega!_ 🛵",
      ].join("\n")

    case "order.ready":
      if (mode !== "pickup") {
        return [
          `✅ *Pedido${ref(id)} pronto!*`,
          "",
          mode==="external_delivery"?"Seu pedido está pronto. A entrega é acompanhada pela plataforma parceira.":"Seu pedido já está preparado e aguarda a saída para entrega.",
          ...(mode==="external_delivery"?[]:["","_Avisaremos quando estiver a caminho._ 🛵"]),
        ].join("\n")
      }
      return [
        `✅ *Pedido${ref(id)} pronto para retirada!*`,
        "",
        `${nameLead}seu pedido está te esperando.`,
        "",
        "🏪 *Retire aqui:*",
        PICKUP_ADDRESS,
        "",
        "🧭 *Venha pelo GPS:*",
        PICKUP_MAP,
        // Em Pronto nao repetir instrucao financeira que pode ter mudado.
      ].join("\n")

    case "delivery.started":
    case "delivery.next_stop": {
      const isDeparture = template === "delivery.started" ||
        payload.source_event_type === "delivery.out_for_delivery"
      const ahead = payload.stops_ahead
      const planned = payload.planned_stop
      const rank = payload.pending_stop_rank
      const total = payload.total_stops
      const validPosition = typeof ahead === "number" && Number.isSafeInteger(ahead) &&
        typeof planned === "number" && Number.isSafeInteger(planned) &&
        typeof rank === "number" && Number.isSafeInteger(rank) &&
        typeof total === "number" && Number.isSafeInteger(total) &&
        total >= 1 && total <= 40 && ahead >= 0 && ahead < total &&
        planned === ahead + 1 && rank === ahead + 1 &&
        payload.first_stop === (ahead === 0)
      if (isDeparture) {
        const address = addressLines(payload)
        const ordinal = ["", "primeira", "segunda", "terceira", "quarta", "quinta", "sexta", "sétima", "oitava", "nona", "décima"]
        let body = `${nameLead}seu pedido saiu para entrega.`
        if (validPosition && typeof ahead === "number" && typeof rank === "number") {
          const position = ordinal[rank] || `${rank}ª`
          body = `${nameLead}seu pedido saiu para entrega.\n\n📍 *Sua posição na rota:* ${position} parada prevista.`
          if (ahead > 0) body += (ahead === 1 ? "\n\nExiste uma parada antes da sua." : `\n\nExistem ${ahead} paradas antes da sua.`) + " Avisaremos quando chegar a sua vez."
          else body += "\n\nAinda não temos previsão exata de chegada."
        } else if (typeof ahead === "number" && Number.isSafeInteger(ahead) && ahead > 0 && ahead < 40) {
          // Compatibilidade: contexto parcial não prova ordinal absoluto.
          body = `${nameLead}seu pedido saiu para entrega e entrou na rota. Avisaremos quando chegar a sua vez.`
        }
        return [
          `🛵 *Pedido${ref(id)} a caminho!*`,
          "",
          body,
          ...(address.length ? ["", `🏠 *Destino:* ${address.join(" • ")}`] : []),
        ].join("\n")
      }
      const previousCompleted = payload.previous_stop_completed === true
      return [
        "📍 *Você é a próxima parada!*",
        "",
        previousCompleted
          ? `${nameLead}o entregador finalizou a parada anterior e agora está seguindo para o seu endereço.`
          : `${nameLead}o entregador está seguindo para o seu endereço.`,
        "",
        "_Seu pedido está cada vez mais perto!_ 🛵",
        "Ainda não temos previsão exata de chegada.",
      ].join("\n")
    }

    case "delivery.position_changed":
      return ""

    case "order.pickup_completed":
    case "delivery.completed": {
      const items = itemLines(payload)
      return [
        mode === "pickup" ? `✅ *Pedido${ref(id)} retirado!*` : `❤️ *Pedido${ref(id)} entregue!*`,
        "",
        name ? `*${name}*, obrigado por escolher a Da Família Lanches!` : "Obrigado por escolher a Da Família Lanches!",
        "Esperamos que aproveite cada mordida. 🍔",
        ...(items.length ? ["", "🧾 *Seu pedido*", "", ...items] : []),
        // Concluir entrega nao significa confirmar pagamento.
        "",
        "_Bom apetite e até a próxima!_",
        "_Aqui o sabor é de casa_ ❤️",
      ].join("\n")
    }

    case "delivery.failed":
      return [
        `⚠️ *Ocorrência na entrega${id?` do pedido #${id}`:""}*`,
        "",
        "Nossa equipe vai verificar a situação. Se precisar, pode chamar por aqui.",
      ].join("\n")

    case "order.redelivery_requested":
    case "order.redelivery_fee_accepted":
    case "delivery.redelivery_decided":
    case "delivery.redelivery_fee_settled":
      return redeliveryText(template, payload, id)

    case "order.cancelled": {
      const reason = safeMd(payload.cancel_public_message || payload.cancelPublicMessage).slice(0, 700)
      return [
        `🚫 *Pedido${ref(id)} cancelado*`,
        ...(reason ? ["", `📋 ${reason}`] : []),
        "",
        name ? `*${name}*, se precisar de ajuda, é só chamar por aqui.` : "Se precisar de ajuda, é só chamar por aqui.",
      ].join("\n")
    }

    default:
      throw new Error(`UNSUPPORTED_TEMPLATE:${template}`)
  }
}

async function sendWhatsApp(to: string, text: string, oneShot = true, disableLinkPreview = true) {
  if (!text.trim()) return null
  if(!ACTIVE || (CANARY && to!==CANARY_PHONE.slice(1))) throw Error("BOT_ROLLOUT_BLOCKED")
  // R85: jamais cair nas credenciais do bot financeiro.
  const url = Deno.env.get("DFL_EVOLUTION_API_URL")
  const instance = Deno.env.get("DFL_EVOLUTION_INSTANCE")
  const apiKey = Deno.env.get("DFL_EVOLUTION_API_KEY")
  if (!url || !instance || !apiKey) throw new Error("EVOLUTION_NOT_CONFIGURED")

  const response = await fetch(`${url}/message/sendText/${instance}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: apiKey },
    body: JSON.stringify({ number: to, text, linkPreview: false }),
    ...(oneShot ? { redirect: "error" as const, signal: AbortSignal.timeout(6500) } : {}),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    // Classificação limitada e sanitizada: HTTP 400 não significa desconexão.
    const detail = JSON.stringify(body).slice(0,1500).toLowerCase()
    const reason = /instance.{0,30}not found|instance.{0,30}does not exist/.test(detail) ? "INSTANCE_NOT_FOUND" :
      /not registered|not on whatsapp|invalid.{0,20}number/.test(detail) ? "RECIPIENT_REJECTED" :
      response.status===401||response.status===403 ? "AUTH_REJECTED" :
      response.status===429 ? "RATE_LIMITED" : "REVIEW_REQUIRED"
    throw new Error("EVOLUTION_HTTP_"+response.status+"_"+reason)
  }
  const id=body?.key?.id || body?.message?.key?.id || body?.id
  return typeof id==="string"&&id.trim() ? id.trim() : null
}

async function recoverStaleLocks() {
  const cutoff = new Date(Date.now() - 5 * 60_000).toISOString()
  // R33: a resposta da Evolution pode ser incerta após crash/timeout.
  // Nunca devolver um next-stop manual ao pending, pois poderia duplicar.
  const { error: manualStaleError } = await canaryScope(supabase
    .from("dfl_messaging_outbox")
    .update({status:"dead_letter",locked_at:null,locked_by:null,
      last_error:"R33_STALE_MANUAL_NEXT_STOP_REVIEW",updated_at:new Date().toISOString()})
    .eq("status","processing").eq("source","manual").eq("event_type","delivery.next_stop")
    .lt("locked_at",cutoff))
  if (manualStaleError) throw manualStaleError
  // R33: retirada manual v2 usa a mesma proteção de não retransmissão.
  const { error: pickupStaleError } = await canaryScope(supabase
    .from("dfl_messaging_outbox")
    .update({status:"dead_letter",locked_at:null,locked_by:null,
      last_error:"R33_STALE_MANUAL_PICKUP_REVIEW",updated_at:new Date().toISOString()})
    .eq("status","processing").eq("source","manual")
    .in("event_type",["order.created","order.production","order.ready","order.pickup_completed"]).contains("payload",{manual_pickup_v1:true})
    .lt("locked_at",cutoff))
  if (pickupStaleError) throw pickupStaleError
  // R76: nao reencaminhar mensagens de cozinha apos lock expirado.
  const { error: kitchenStaleError } = await canaryScope(supabase
    .from("dfl_messaging_outbox")
    .update({status:"dead_letter",locked_at:null,locked_by:null,
      last_error:"R76_STALE_KITCHEN_REVIEW",updated_at:new Date().toISOString()})
    .eq("status","processing").eq("source","manual")
    .in("event_type",["order.production","order.ready"])
    .contains("payload",{delivery_stage_v1:true})
    .lt("locked_at",cutoff))
  if (kitchenStaleError) throw kitchenStaleError
  const { error } = await canaryScope(supabase
    .from("dfl_messaging_outbox")
    .update({
      status: "dead_letter",
      locked_at: null,
      locked_by: null,
      last_error: "R85_STALE_PROVIDER_STATE_REVIEW",
      updated_at: new Date().toISOString(),
    })
    .eq("status", "processing")
    // R85: nenhum lock expirado pode autorizar um segundo POST ao provedor.
    // Stale manual pickup rows were already moved to dead_letter above.
    // Do NOT use NOT(JSON field = true): SQL NULL would exclude every legacy row.
    .lt("locked_at", cutoff))
  if (error) throw error
}


/** R33 one-shot, OFF by default, with only business state (no PII). */
const r33IsManualNext = (row: Record<string,unknown>) =>
  row.source === "manual" && row.event_type === "delivery.next_stop"
const r33IsManualPickup = (row: Record<string,unknown>) =>
  row.source === "manual" && ["order.created","order.production","order.ready","order.pickup_completed"].includes(String(row.event_type)) &&
  record(row.payload).manual_pickup_v1 === true
// R76: somente cozinha manual; nunca mensagens do Site ou retirada R33.
const r76IsManualKitchen = (row: Record<string,unknown>) => {
  const p=record(row.payload);
  return row.source==="manual" &&
    p.manual_pickup_v1!==true && (row.event_type==="order.production" || row.event_type==="order.ready");
}
const pickupObject=(x:unknown):x is Record<string,unknown>=>Boolean(x&&typeof x==='object'&&!Array.isArray(x));
const pickupTxt=(x:unknown)=>typeof x==='string'?x.trim():'';
const pickupIso=(x:string)=>/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
function r33ValidManualPickup(value:unknown,now=Date.now()):boolean {
  if(!pickupObject(value)||value.source!=='manual')return false;
  const type=value.event_type;
  if(type!=='order.created'&&type!=='order.production'&&type!=='order.ready'&&type!=='order.pickup_completed')return false;
  const orderId=pickupTxt(value.order_id),deliveryId=orderId.replace(/^entregas:/,'');
  if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(deliveryId)||orderId!==`entregas:${deliveryId}`)return false;
  const p=value.payload;
  if(!pickupObject(p)||p.delivery_id!==deliveryId||p.fulfillment_mode!=='pickup'||
    p.manual_pickup_v1!==true||p.manual_messaging_opt_in_v1!==true||
    p.notify_whatsapp!==true||p.delivery_stage_v1===true||(type==='order.pickup_completed'?p.completed!==true:p.completed===true))return false;
  const key=pickupTxt(p.transition_key);
  if(!/^[a-f0-9]{64}$/.test(key)||value.event_id!==`manual-msg-v2__${type}__${deliveryId}__${key}`)return false;
  const at=pickupTxt(value.occurred_at),authority=pickupTxt(type==='order.created'?p.created_at:type==='order.production'?p.preparation_started_at:type==='order.ready'?p.pickup_ready_at:p.completed_at);
  if(!pickupIso(at)||at!==authority)return false;
  const ms=Date.parse(at),maxAge=type==='order.created'?15*60_000:7*60_000;
  if(ms>now+30_000||now-ms>maxAge)return false;
  if((type==='order.created'||type==='order.production')&&pickupTxt(p.pickup_ready_at))return false;
  if(type==='order.created'&&pickupTxt(p.preparation_started_at))return false;
  const created=pickupTxt(p.created_at),preparing=pickupTxt(p.preparation_started_at),ready=pickupTxt(p.pickup_ready_at);
  if((type==='order.production'||type==='order.pickup_completed')&&(!pickupIso(created)||Date.parse(created)>ms+30_000))return false;
  if(type==='order.ready'&&((created&&(!pickupIso(created)||Date.parse(created)>ms+30_000))||(preparing&&(!pickupIso(preparing)||Date.parse(preparing)>ms))))return false;
  if(type==='order.pickup_completed'&&(!pickupIso(ready)||Date.parse(ready)>ms||Date.parse(ready)<Date.parse(created)-30_000||
     (preparing&&(!pickupIso(preparing)||Date.parse(preparing)>Date.parse(ready)))))return false;
  if(type==='order.ready'&&p.previous_stop_completed===true)return false;
  return true;
}

/** Recovery requires a freshly authorized revision and real persisted stage evidence.
 * It does not authorize replay; the semantic fence decides at send time.
 */
function botRecoveryValid(value:Record<string,unknown>,now=Date.now()):boolean{
 const p=value.payload as Record<string,unknown>|null;
 if(value.source!=='manual'||!p||typeof p!=='object'||Array.isArray(p)||p.bot_recovery_v1!==true||p.manual_messaging_opt_in_v1!==true||p.notify_whatsapp!==true)return false;
 const type=String(value.event_type||''),id=String(p.delivery_id||''),key=String(p.recovery_key||''),revision=String(p.manual_contact_revision||'');
 if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(id)||value.order_id!=='entregas:'+id||!/^bot-v1-[A-Za-z0-9_-]{16,100}$/.test(revision)||! /^[a-f0-9]{64}$/.test(key))return false;
 if((value.event_id||value.source_event_id)!=='bot-recovery-v1__'+type+'__'+id+'__'+key)return false;
 if(!['loja','manual','ifood','food99','keeta'].includes(String(p.origin)))return false;
 const stage=Date.parse(String(p.stage_occurred_at||'')),request=Date.parse(String(p.recovery_requested_at||''));
 if(!Number.isFinite(stage)||!Number.isFinite(request)||stage>request+30000||request>now+30000||now-request>20*60000)return false;
 const localDay=(ms:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(ms);
 if(localDay(stage)!==localDay(request))return false;
 const mode=String(p.fulfillment_mode||'');
 if(mode==='external_delivery'&&(!['ifood','food99','keeta'].includes(String(p.origin))||!['order.production','order.ready'].includes(type)))return false;
 if(mode==='pickup'&&!['order.created','order.production','order.ready','order.pickup_completed'].includes(type))return false;
 if(mode==='delivery'&&(p.logistics_provider!=='dfl'||!['order.created','order.production','order.ready','delivery.started','delivery.next_stop','delivery.completed'].includes(type)))return false;
 if(!['pickup','delivery','external_delivery'].includes(mode))return false;
 if((type==='delivery.completed'||type==='order.pickup_completed')!==(p.completed===true))return false;
 if(type==='delivery.next_stop'&&(p.previous_stop_completed!==true||p.previous_stop_completed_at!==p.stage_occurred_at))return false;
 return true;
}
function botRecoveryGate(p:Record<string,unknown>,type:string,get:(name:string)=>string|undefined,layer:'site'|'ingest'|'worker'):boolean{
 if(get('DFL_BOT_RECOVERY_ENABLED')!=='true'||get('DFL_MANUAL_MESSAGING_KILL_SWITCH')!=='false')return false;
 const mode=p.fulfillment_mode;
 if(mode==='external_delivery'&&get('DFL_BOT_MARKETPLACE_KITCHEN_ENABLED')!=='true')return false;
 const suffix=layer==='site'?'':layer==='ingest'?'_INGEST':'_WORKER';
 if(mode==='pickup'){
  if(get('DFL_MANUAL_PICKUP'+suffix+'_ENABLED')!=='true'||get('DFL_MANUAL_PICKUP'+suffix+'_KILL_SWITCH')!=='false')return false;
  if(p.origin!=='loja'&&p.origin!=='manual'&&get('DFL_MANUAL_MARKETPLACE_PICKUP_ENABLED')!=='true')return false;
 }
 if(type==='delivery.next_stop'&&(get('DFL_MANUAL_NEXT_STOP'+suffix+'_ENABLED')!=='true'||get('DFL_MANUAL_NEXT_STOP'+suffix+'_KILL_SWITCH')!=='false'))return false;
 if((type==='order.production'||type==='order.ready')&&mode!=='pickup'&&layer!=='ingest'&&
    (get('DFL_R76_KITCHEN'+suffix+'_ENABLED')!=='true'||get('DFL_R76_KITCHEN'+suffix+'_KILL_SWITCH')!=='false'))return false;
 return true;
}

function r33ReviewReason(row: Record<string,unknown>): string | null {
  const p=record(row.payload),id=rawText(row.source_event_id),now=Date.now()
  if(row.event_type==='order.payment_confirmed')return Deno.env.get('DFL_BOT_PIX_CONFIRMATION_V2_ENABLED')==='true'&&pixConfirmationValid(String(row.source),String(row.event_type),String(row.order_id),p)?null:'PIX_CONFIRMATION_INVALID_OR_OFF'
  if(REDELIVERY_EVENTS.has(String(row.event_type)))return redeliveryOn()&&row.source==='site'&&/^redelivery-v1-[a-f0-9]{64}$/.test(id)&&p.redelivery_scope===id?null:'REDELIVERY_INVALID_OR_OFF'
  if(p.bot_recovery_v1===true)return botRecoveryValid(row,now)&&botRecoveryGate(p,String(row.event_type),key=>Deno.env.get(key),'worker')?null:'BOT_RECOVERY_INVALID_OR_OFF'
  if(r33IsManualNext(row)){
    if(Deno.env.get("DFL_MANUAL_NEXT_STOP_WORKER_ENABLED")!=="true" ||
      Deno.env.get("DFL_MANUAL_NEXT_STOP_WORKER_KILL_SWITCH")!=="false")return "R33_MANUAL_NEXT_STOP_WORKER_OFF"
    const at=Date.parse(rawText(p.previous_stop_completed_at))
    const match=/^manual-msg-v2__delivery\.next_stop__(dfl-[A-Za-z0-9-]{12,120})__([a-f0-9]{64})$/.exec(id)
    if(!match || String(row.order_id)!==`entregas:${match[1]}` ||
      p.delivery_id!==match[1] || p.transition_key!==match[2] ||
      p.previous_stop_completed!==true || p.stops_ahead!==0 ||
      p.pending_stop_rank!==1 || p.route_started!==true || p.route_closed!==false ||
      p.manual_messaging_opt_in_v1!==true || p.notify_whatsapp!==true ||
      !Number.isFinite(at)||at>now+30_000||now-at>7*60_000) return "R33_NEXT_STOP_STALE_OR_INVALID"
  }
  const sitePickupCompletion=row.source==="site"&&row.event_type==="order.pickup_completed"&&p.site_pickup_completed_v1===true&&fulfillment(p)==="pickup"&&Deno.env.get("DFL_BOT_SITE_PICKUP_COMPLETION_ENABLED")==="true"
  if(!sitePickupCompletion&&(row.event_type==="order.pickup_completed"||p.manual_pickup_v1===true)&&!r33IsManualPickup(row))return "R33_PICKUP_INVALID"
  if(r33IsManualPickup(row)){
    if(Deno.env.get("DFL_MANUAL_PICKUP_WORKER_ENABLED")!=="true"||Deno.env.get("DFL_MANUAL_PICKUP_WORKER_KILL_SWITCH")!=="false")return "R33_PICKUP_GATE_CLOSED"
    const type=row.event_type,at=type==="order.created"?p.created_at:type==="order.production"?p.preparation_started_at:type==="order.ready"?p.pickup_ready_at:p.completed_at
    if(!r33ValidManualPickup({source:row.source,event_type:type,order_id:row.order_id,event_id:row.source_event_id,occurred_at:at,payload:p},now))return "R33_PICKUP_INVALID_OR_STALE"
  }
  if(r76IsManualKitchen(row)){
    if(Deno.env.get("DFL_R76_KITCHEN_WORKER_ENABLED")!=="true" ||
       Deno.env.get("DFL_R76_KITCHEN_WORKER_KILL_SWITCH")!=="false")
      return "R76_KITCHEN_WORKER_OFF";
    const type=rawText(row.event_type),deliveryId=rawText(p.delivery_id),
      orderId=rawText(row.order_id),eventId=rawText(row.source_event_id);
    const created=Date.parse(rawText(p.created_at)),
      preparing=Date.parse(rawText(p.preparation_started_at)),
      ready=Date.parse(rawText(p.preparation_ready_at)),
      at=type==="order.production"?preparing:ready,
      active=Date.parse(Deno.env.get("DFL_R76_KITCHEN_WORKER_ACTIVATED_AT")||"");
    if(!/^dfl-[A-Za-z0-9-]{12,120}$/.test(deliveryId) ||
      orderId!=="entregas:"+deliveryId ||
      eventId!=="msg-v2__"+type+"__"+orderId ||
      !/^[a-f0-9]{64}$/.test(rawText(p.transition_key)) ||
      p.delivery_stage_v1!==true || p.manual_pickup_v1===true ||
      p.fulfillment_mode!=="delivery" || p.logistics_provider!=="dfl" ||
      !["loja","manual","ifood","food99","keeta"].includes(rawText(p.origin)) ||
      !["manual","dfl_entregas"].includes(rawText(p.source_system)) ||
      p.manual_messaging_opt_in_v1!==true || p.notify_whatsapp!==true ||
      !/^55[1-9]\d{9,10}$/.test(rawText(row.customer_phone)) ||
      !Number.isFinite(created) || !Number.isFinite(preparing) ||
      !Number.isFinite(at) || !Number.isFinite(active) ||
      created<active || preparing<created || at<created || at<active ||
      at>now+30_000 || now-at>7*60_000 ||
      (type==="order.production" && Number.isFinite(ready)) ||
      (type==="order.ready" && (!Number.isFinite(ready)||ready<preparing)) ||
      Number(row.attempts||0)!==0)
      return "R76_KITCHEN_STALE_OR_INVALID";
  }
  return null
}
async function r33Review(rowId:string,lock:string,reason:string){
  const {error}=await supabase.from("dfl_messaging_outbox")
    .update({status:"dead_letter",sent_at:null,provider_message_id:null,last_error:reason,
      locked_at:null,locked_by:null,updated_at:new Date().toISOString()})
    .eq("id",rowId).eq("status","processing").eq("locked_by",lock)
  if(error)throw error
}

// Only affirmative persisted confirmation can clear obsolete collection instructions.
function pixAuthorityMatches(row:Record<string,unknown>,ack:Record<string,unknown>){
 if(row.event_type!=="order.payment_confirmed")return true
 const p=record(row.payload)
 return ack.payment_confirmed===true&&ack.payment_method==="pix"&&ack.pix_confirmed_at===p.pix_confirmed_at&&ack.pix_amount_cents===Math.round(Number(p.total)*100)&&ack.pix_fulfillment===p.fulfillment_mode
}
// Reconcile queued commercial instructions against the authoritative Site state.
// Do not infer change, payment confirmation, or amounts from a stale snapshot.
function applyCurrentUnpaidSitePayment(payload:Record<string,unknown>,ack:Record<string,unknown>){
  if(ack.payment_confirmed!==false)return
  const method=rawText(ack.payment_method).trim().toLowerCase()
  if(!["pix","dinheiro","cartao"].includes(method)||method===paymentMethod(payload))return
  payload.payment_method=method
  payload.is_paid=false
  payload.isPaid=false
  payload.paid=false
  payload.payment_status="pending"
  payload.payment_state="pending"
  delete payload.change_for
  delete payload.changeFor
}

function applyConfirmedPayment(payload:Record<string,unknown>,ack:Record<string,unknown>){
  if(ack.payment_confirmed!==true)return
  payload.is_paid=true
  payload.payment_status="paid"
  payload.payment_state="paid"
  const method=rawText(ack.payment_method).slice(0,40)
  if(method)payload.payment_method=method
  delete payload.change_for
  delete payload.changeFor
}

/** Checagem no Site antes do POST: protege a fila já existente contra telefone/consentimento alterado. */
async function r85AuthorityCheck(row:Record<string,unknown>,payload:Record<string,unknown>):Promise<string|null>{
  if(row.source==="manual"){
    const token=Deno.env.get("DFL_MESSAGING_WORKER_TOKEN")||""
    const configured=Deno.env.get("DFL_ENTREGAS_MESSAGING_AUTHORITY_URL")||""
    if(!token||!configured)throw Error("BOT_MANUAL_AUTHORITY_NOT_CONFIGURED")
    const url=new URL(configured)
    if(url.protocol!=="https:"||url.hostname!=="dfl-entregas.vercel.app"||
       url.pathname!=="/api/integration/bot-recipient-check"||url.search||url.hash||url.username||url.password)
      throw Error("BOT_MANUAL_AUTHORITY_NOT_CONFIGURED")
    const p=record(row.payload)
    const res=await fetch(url.href,{method:"POST",headers:{"content-type":"application/json","x-dfl-messaging-worker-token":token},
      body:JSON.stringify({orderId:row.order_id,source:"manual",eventType:row.event_type,phone:row.customer_phone,
        previousStopCompletedAt:p.previous_stop_completed_at||"",contactRevision:p.manual_contact_revision||"",recovery:p.bot_recovery_v1===true,stageOccurredAt:p.stage_occurred_at||""}),
      redirect:"error",signal:AbortSignal.timeout(5000)})
    const ack=await res.json().catch(()=>null)
    if(!res.ok||ack?.ok!==true||typeof ack?.allowed!=="boolean")throw Error("BOT_MANUAL_AUTHORITY_UNAVAILABLE")
    if(ack.allowed&&!pixAuthorityMatches(row,ack))return "PIX_AUTHORITY_MISMATCH"
  if(ack.allowed)applyConfirmedPayment(payload,ack)
    return ack.allowed?null:["CONTACT_CHANGED","CONTACT_REVISION_CHANGED"].includes(ack.reason)?"BOT_CONTACT_CHANGED":"BOT_MANUAL_AUTHORITY_BLOCKED"
  }
  if(row.source!=="site"&&row.source!=="entregas")return "BOT_SOURCE_NOT_AUTHORIZED"
  const token=Deno.env.get("DFL_MESSAGING_WORKER_TOKEN")||""
  if(!token)throw new Error("R85_AUTHORITY_NOT_CONFIGURED")
  const endpoint=new URL(Deno.env.get("DFL_SITE_MESSAGING_AUTHORITY_URL")||"https://dafamilialanches.com.br/api/integration/messaging-recipient-check")
  if(endpoint.protocol!=="https:"||!["dafamilialanches.com.br","www.dafamilialanches.com.br","dafamilialanches.vercel.app"].includes(endpoint.hostname)||
     endpoint.pathname!=="/api/integration/messaging-recipient-check"||endpoint.search||endpoint.hash||endpoint.username||endpoint.password)
    throw new Error("R85_AUTHORITY_NOT_CONFIGURED")
  const p=record(row.payload)
  const res=await fetch(endpoint.href,{method:"POST",headers:{"content-type":"application/json","x-dfl-messaging-worker-token":token},
    body:JSON.stringify({orderId:row.order_id,source:row.source,eventType:row.event_type,phone:row.customer_phone,
      sourceEventType:p.source_event_type||"",occurredAt:p.source_event_occurred_at||row.created_at,redeliveryNotice:p.redelivery_notice,siteRecovery:p.site_recovery_v1===true,siteConsentRevision:p.site_consent_revision||"",recoveryStageAt:p.recovery_stage_at||""}),
    redirect:"error",signal:AbortSignal.timeout(5000)})
  const ack=await res.json().catch(()=>null)
  if(!res.ok||ack?.ok!==true||typeof ack?.allowed!=="boolean")throw new Error("R85_AUTHORITY_UNAVAILABLE")
  if(ack.allowed&&!pixAuthorityMatches(row,ack))return "PIX_AUTHORITY_MISMATCH"
  if(ack.allowed){applyConfirmedPayment(payload,ack);applyCurrentUnpaidSitePayment(payload,ack)}
  return ack.allowed?null:ack.reason==="R85_CONTACT_REVISION_CHANGED"?"R85_CONTACT_REVISION_CHANGED":"R85_AUTHORITY_BLOCKED"
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "METHOD_NOT_ALLOWED" }, 405)
  if (!authorized(req)) return json({ ok: false, error: "UNAUTHORIZED" }, 401)

  try {
    // A dry run must not change any queue state.
    if (ACTIVE) await recoverStaleLocks()

    const now = new Date().toISOString()
    const { data: rows, error } = await canaryScope(supabase
      .from("dfl_messaging_outbox")
      .select("id,source,source_event_id,event_type,order_id,customer_phone,customer_name,payload,attempts,created_at")
      .eq("status", "pending")
      .lte("next_attempt_at", now)
      .order("created_at", { ascending: true })).limit(10)

    if (error) throw error
    if (!rows?.length) return json({ ok: true, active: ACTIVE, processed: 0, pending: 0 })

    if (!ACTIVE) {
      return json({ ok: true, active: false, dry_run: true, pending: rows.length })
    }

    let sent = 0
    let failed = 0
    for (const row of rows) {
      if(!rolloutAllows(row)) continue
      const attempts = Number(row.attempts || 0) + 1
      const lock = crypto.randomUUID()
      const claimedAt = new Date().toISOString()
      const { data: claimed, error: claimError } = await canaryScope(supabase
        .from("dfl_messaging_outbox")
        .update({
          status: "processing",
          attempts,
          locked_at: claimedAt,
          locked_by: lock,
          updated_at: claimedAt,
        })
        .eq("id", row.id)
        .eq("status", "pending")).select("id")
        .maybeSingle()
      if (claimError || !claimed) continue

      let providerAttempted=false
      let providerAccepted=false
      try {
        const reason=r33ReviewReason(row)
        if(reason){await r33Review(row.id,lock,reason);failed++;continue}
        const sensitive = new Set(["order.created", "order.production", "order.ready", "delivery.started", "delivery.next_stop", "delivery.completed", "order.pickup_completed", "delivery.failed", "order.pix_copied", "order.payment_confirmed", ...REDELIVERY_EVENTS])
        if (row.order_id && sensitive.has(String(row.event_type))) {
          const { data: cancellations, error: checkError } = await supabase.from("dfl_messaging_outbox")
            .select("id").eq("order_id", row.order_id).eq("event_type", "order.cancelled").limit(1)
          if (checkError) throw new Error("CANCELLATION_CHECK_FAILED")
          if (cancellations?.length) {
            const { error: skipError } = await supabase.from("dfl_messaging_outbox")
              .update({ status: "failed", sent_at: null, provider_message_id: null, last_error: "SKIPPED_ORDER_CANCELLED", locked_by: null, locked_at: null, updated_at: new Date().toISOString() })
              .eq("id", row.id).eq("locked_by", lock)
            if (skipError) throw skipError
            continue
          }
        }
        // DFL R21: a conclusão é terminal para avisos de rota, mesmo quando
        // a projeção da próxima parada chegou em ordem diferente.
        // A consulta acontece com o pedido já reivindicado, imediatamente
        // antes do envio ao provedor. Erros bloqueiam o envio (fail closed).
        if (row.order_id && (
          row.event_type === "delivery.next_stop" ||
          row.event_type === "delivery.started" ||
          row.event_type === "order.production" ||
          row.event_type === "order.ready" ||
          row.event_type === "order.created" ||
          row.event_type === "delivery.failed" ||
          row.event_type === "order.pix_copied" ||
          row.event_type === "order.payment_confirmed" ||
          // O recibo da taxa continua verdadeiro depois da entrega; as demais etapas não.
          (REDELIVERY_EVENTS.has(String(row.event_type)) && row.event_type !== "delivery.redelivery_fee_settled")
        )) {
          const { data: completed, error: terminalError } = await supabase
            .from("dfl_messaging_outbox")
            .select("id")
            .eq("order_id", row.order_id)
            .in("event_type", ["delivery.completed","order.pickup_completed"])
            .limit(1)
          if (terminalError) throw new Error("DELIVERY_TERMINAL_CHECK_FAILED")
          if (completed?.length) {
            const { error: skipError } = await supabase
              .from("dfl_messaging_outbox")
              .update({
                status: "failed", sent_at: null, provider_message_id: null,
                last_error: "SKIPPED_DELIVERY_ALREADY_COMPLETED",
                locked_by: null, locked_at: null,
                updated_at: new Date().toISOString(),
              })
              .eq("id", row.id).eq("locked_by", lock)
            if (skipError) throw skipError
            continue
          }
        }
        // R22 P0: nao entregar eventos logisticos a pedidos de retirada.
        const deliveryOnly = new Set(["delivery.started", "delivery.next_stop", "delivery.position_changed", "delivery.failed"])
        if (fulfillment(record(row.payload)) === "pickup" && deliveryOnly.has(String(row.event_type))) {
          const { error: pickupError } = await supabase.from("dfl_messaging_outbox")
            .update({ status:"failed", sent_at:null, provider_message_id:null,
              last_error:"SKIPPED_PICKUP_LOGISTICS", locked_by:null, locked_at:null,
              updated_at:new Date().toISOString() })
            .eq("id",row.id).eq("locked_by",lock)
          if (pickupError) throw pickupError
          continue
        }
        // BM10: a charge reminder is obsolete once payment is confirmed (or queued
        // for confirmation). Checked with the row already claimed, fail closed.
        if (row.order_id && row.event_type === "order.pix_copied") {
          const { data: confirmed, error: confirmedError } = await supabase.from("dfl_messaging_outbox")
            .select("id").eq("order_id", row.order_id).eq("event_type", "order.payment_confirmed")
            .in("status", ["pending", "processing", "sent"]).limit(1)
          if (confirmedError) throw new Error("PIX_CONFIRMATION_CHECK_FAILED")
          if (confirmed?.length) {
            const { error: skipError } = await supabase.from("dfl_messaging_outbox")
              .update({ status: "failed", sent_at: null, provider_message_id: null, last_error: "SKIPPED_PIX_ALREADY_CONFIRMED", locked_by: null, locked_at: null, updated_at: new Date().toISOString() })
              .eq("id", row.id).eq("locked_by", lock)
            if (skipError) throw skipError
            continue
          }
        }
        if (row.order_id && row.event_type === "order.payment_confirmed") {
          // Withdraw any still-pending charge reminders; audit trail stays in the table.
          await supabase.from("dfl_messaging_outbox")
            .update({ status: "failed", last_error: "SKIPPED_PIX_ALREADY_CONFIRMED", locked_by: null, locked_at: null, updated_at: new Date().toISOString() })
            .eq("order_id", row.order_id).eq("event_type", "order.pix_copied").eq("status", "pending")
        }
        const currentPayload={...record(row.payload)}
        const authorityReason=await r85AuthorityCheck(row,currentPayload)
        if(authorityReason){await r33Review(row.id,lock,authorityReason);failed++;continue}
        const text=withCampaign(render(String(row.event_type),currentPayload,row.order_id,row.customer_name),currentPayload)
        // BOT-06: reserve the business stage atomically across all emitters.
        // Fail closed if the RPC is absent, denied or its response is uncertain.
        if(!text.trim()&&row.event_type==="order.pix_copied"){
          // Payment became confirmed (or method changed) after queuing: drop quietly, never review/dead-letter.
          await supabase.from("dfl_messaging_outbox")
            .update({ status: "failed", sent_at: null, provider_message_id: null, last_error: "SKIPPED_PIX_NO_LONGER_PENDING", locked_by: null, locked_at: null, updated_at: new Date().toISOString() })
            .eq("id", row.id).eq("locked_by", lock)
          continue
        }
        if(!text.trim()){await r33Review(row.id,lock,"BOT_EMPTY_TEMPLATE");failed++;continue}
        const {data:reservation,error:reserveError}=await supabase.rpc("dfl_bot_reserve_send_v1",{p_id:row.id,p_lock:lock})
        if(reserveError || reservation!=="RESERVED"){
          await r33Review(row.id,lock,reserveError?"BOT_FENCE_UNAVAILABLE":"BOT_FENCE_BLOCKED");failed++;continue
        }
        // Persist the newly confirmed payment before attempting delivery, while
        // retaining the same order identity and all commercial fields.
        if(JSON.stringify(currentPayload)!==JSON.stringify(record(row.payload))){
          const {data:refreshed,error:refreshError}=await supabase.from("dfl_messaging_outbox")
            .update({payload:currentPayload,updated_at:new Date().toISOString()})
            .eq("id",row.id).eq("status","processing").eq("locked_by",lock).select("id").maybeSingle()
          if(refreshError||!refreshed){await r33Review(row.id,lock,"BOT_PAYLOAD_REFRESH_UNCERTAIN");failed++;continue}
        }
        const {data:begun,error:beginError}=await supabase.rpc("dfl_bot_begin_send_v1",{p_id:row.id,p_lock:lock})
        if(beginError||begun!==true){await r33Review(row.id,lock,"BOT_ATTEMPT_BEGIN_BLOCKED");failed++;continue}
        // Provider non-idempotent: a partir daqui nenhuma falha autoriza reenvio automático.
        providerAttempted=true
        const providerId = await sendWhatsApp(String(row.customer_phone), text, true, true)
        if(!providerId)throw new Error("R85_PROVIDER_RECEIPT_UNCERTAIN")
        const {data:durableReceipt,error:receiptError}=await supabase.rpc("dfl_bot_settle_send_v1",{
          p_id:row.id,p_state:"accepted_by_provider",p_receipt:providerId})
        if(receiptError||durableReceipt!==true)throw new Error("R85_PROVIDER_SETTLEMENT_UNCERTAIN")
        providerAccepted=true
        // The RPC settles both ledger and outbox atomically.
        sent++
      } catch (err) {
        if(providerAttempted||r33IsManualNext(row)||r33IsManualPickup(row)||r76IsManualKitchen(row)){
          // A timeout may mean the provider already accepted this message.
          // Permanent review instead of a second send on any instance.
          const code=err instanceof Error ? err.message : ""
          const reason=/^EVOLUTION_HTTP_\d{3}_[A-Z_]+$/.test(code)?code:
            providerAttempted?"R85_PROVIDER_OR_SETTLEMENT_UNCERTAIN_REVIEW":
            r76IsManualKitchen(row)?"R76_KITCHEN_PROVIDER_OR_STATE_UNCERTAIN_REVIEW":"R33_PROVIDER_OR_STATE_UNCERTAIN_REVIEW"
          if(providerAttempted&&!providerAccepted){
            // If the settlement itself is unavailable, attempt_started remains durable.
            // Never convert lack of a receipt into permission to resend.
            const state=/^EVOLUTION_HTTP_(400|401|403|404|422)_/.test(code)?"rejected_by_provider":"delivery_uncertain"
            try{await supabase.rpc("dfl_bot_settle_send_v1",{p_id:row.id,p_state:state,p_receipt:null})}catch{/* fail closed */}
          }
          await r33Review(row.id,lock,reason)
          failed++
          continue
        }
        const dead = attempts >= 5
        const delayMinutes = Math.min(60, 2 ** attempts)
        const retryAt = new Date(Date.now() + delayMinutes * 60_000).toISOString()
        await supabase
          .from("dfl_messaging_outbox")
          .update({
            status: dead ? "dead_letter" : "pending",
            next_attempt_at: retryAt,
            last_error: "BOT_PRE_PROVIDER_ERROR",
            locked_by: null,
            locked_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", row.id)
          .eq("status","processing")
          .eq("locked_by", lock)
        failed++
      }
    }

    return json({ ok: true, active: true, processed: sent + failed, sent, failed })
  } catch (err) {
    console.error("[dfl-messaging-worker] WORKER_ERROR")
    return json({ ok: false, error: "WORKER_ERROR" }, 500)
  }
})
