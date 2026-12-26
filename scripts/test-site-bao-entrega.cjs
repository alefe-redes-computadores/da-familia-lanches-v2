const assert = require("node:assert/strict");
const { loadTs } = require("./lib/ts-module-loader.cjs");
const orders = loadTs("src/lib/baoOrderStatus.ts");

// Perguntas sobre a entrega chegam ao acompanhamento do pedido; perguntas de compra não.
for (const said of ["cadê o motoboy?", "meu lanche já saiu?", "quantas paradas faltam?", "sou o próximo?", "o entregador está chegando?"])
  assert.equal(orders.parseBaoOrderQuestion(said)?.kind, "status", said);
for (const said of ["quero um lanche", "vocês têm entregador?", "quanto é a entrega?"]) assert.equal(orders.parseBaoOrderQuestion(said), null, said);

const answer = (order, said = "cadê o motoboy?") => orders.describeBaoOrders(orders.parseBaoOrderQuestion(said), { loading: false, stale: false, error: "", orders: [{ id: "HML00000001", status: "Saiu para Entrega", metodoPagamento: "dinheiro", itens: [], ...order }] });
// Só o que o Entregas registrou: paradas e "próximo" exigem evento de rota iniciada.
assert.match(answer({ deliveryTrackingEvent: "delivery.position_changed", deliveryStopsAhead: 2, deliveryTotalStops: 4 }).lines[0], /2 paradas antes da sua/);
assert.match(answer({ deliveryTrackingEvent: "delivery.next_stop", deliveryStopsAhead: 0, deliveryTotalStops: 3 }).lines[0], /o próximo|Prepare-se/);
assert.doesNotMatch(answer({ deliveryTrackingEvent: "delivery.assigned", deliveryStopsAhead: 0, deliveryTotalStops: 3 }).lines[0], /próximo|paradas antes/i);
const failed = answer({ deliveryTrackingEvent: "delivery.failed" }).lines[0];
assert.match(failed, /Não conseguimos concluir a entrega/);
assert.doesNotMatch(failed, /a caminho/i);
// Retirada nunca ganha leitura de rota.
assert.doesNotMatch(answer({ tipoEntrega: "pickup", deliveryTrackingEvent: "delivery.next_stop" }).lines.join(" "), /parada|próximo/i);
console.log("Bão entrega: responde com o acompanhamento registrado pelo Entregas.");
