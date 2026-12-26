import fs from "node:fs";

const hook =
  fs.readFileSync("src/hooks/useAdminOrders.ts", "utf8");

function ok(condition, message) {
  if (!condition) {
    console.error("FAIL:", message);
    process.exit(1);
  }
  console.log("OK:", message);
}

ok(
  hook.includes("authoritativeOrdersRef"),
  "autoridade server-side mantida em memória"
);

ok(
  hook.includes('fetch("/api/admin/orders"'),
  "bootstrap server-side preservado"
);

ok(
  hook.includes("onSnapshot(") && hook.includes("activeQuery"),
  "realtime preservado"
);

// 26/12: a fusão passou a partir da autoridade do servidor e sobrepor a fila em tempo real, por ID.
ok(
  hook.includes("const merged = new Map(authoritativeOrdersRef.current)"),
  "snapshot parte da autoridade existente"
);

ok(
  hook.includes("merged.set(id, order)") && hook.includes("realtimeOrdersRef.current"),
  "realtime faz upsert por ID"
);

ok(
  hook.includes("recordFirestoreReadEstimate("),
  "leitura em tempo real instrumentada"
);

ok(
  !hook.includes("adminOrdersRecoveryTick"),
  "watchdog antigo ausente"
);

ok(
  !hook.includes("setInterval(recover, 30000)"),
  "polling agressivo ausente"
);

console.log(
  "ADMIN ORDERS MERGE V2 — CONTRATO OK"
);
