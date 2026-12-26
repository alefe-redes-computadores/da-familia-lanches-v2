require("./lib/feature-source.cjs");
"use strict";
// Agendamento por dia: um dia aberto por vez, sem criar nem presumir horário; rodapé separa subtotal de total.
const assert=require("node:assert/strict"),fs=require("node:fs");
const {scheduleDays,openScheduleDay}=require("./lib/ts-module-loader.cjs").loadTs("src/lib/scheduleDays.ts");
const s=(date,time,disabled)=>({value:`${date}T${time}`,date,time,label:`x · ${time}`,disabled});
const days=scheduleDays([s("2026-12-24","18:00",true),s("2026-12-25","18:00"),s("2026-12-25","18:30",true)]);
assert.deepEqual(days.map(d=>[d.weekday,d.day,d.available,d.slots.length]),[["Qui","24",0,1],["Sex","25",1,2]]);
assert.equal(days[0].title,"Quinta-feira, 24 de dezembro");
assert.equal(openScheduleDay(days,"","").date,"2026-12-25","abre o primeiro dia com vaga");
assert.equal(openScheduleDay(days,"2026-12-24","").date,"2026-12-24");
assert.equal(openScheduleDay(days,"","2026-12-24T18:00").date,"2026-12-24");
assert.deepEqual(scheduleDays([]),[]);
const c=fs.readFileSync("src/components/ui/CheckoutModal.tsx","utf8");
assert(c.includes("<SchedulePicker")&&c.includes("Subtotal · entrega a calcular")&&c.includes("Subtotal · entrega a confirmar"));
console.log("OK: agendamento por dia e rodapé do checkout");
