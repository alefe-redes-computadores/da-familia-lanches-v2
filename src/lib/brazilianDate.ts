/** "2026-12-24" → "24/12/2026"; "2026-12-24T18:30" → "24/12/2026 às 18:30". Valor incompleto devolve vazio. */
export function brazilianDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(value || "");
  if (!match) return "";
  const [, year, month, day, time] = match;
  return `${day}/${month}/${year}${time ? ` às ${time}` : ""}`;
}
