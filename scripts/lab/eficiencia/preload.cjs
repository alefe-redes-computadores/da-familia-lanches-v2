// Contexto da plataforma só no laboratório: a purga real do @vercel/functions chega ao simulador da borda.
const url = process.env.LAB_PURGE_URL;
const send = async (tag) => { await fetch(url + '?tag=' + encodeURIComponent([].concat(tag).join(','))); };
if (url) globalThis[Symbol.for('@vercel/request-context')] = { get: () => ({ purge: { dangerouslyDeleteByTag: send, invalidateByTag: send }, waitUntil: (p) => Promise.resolve(p).catch(() => {}) }) };
