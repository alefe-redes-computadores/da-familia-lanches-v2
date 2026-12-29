/** "Quanto fica minha sacola?" é pergunta sobre a sacola, nunca o nome de um item do cardápio. */
import { plainSpeech } from "@/lib/baoPeople";

export function isBaoBagTotalQuestion(text: string): boolean {
  const said = plainSpeech(text);
  if (/\b(?:bota|coloca|poe|adiciona|joga|manda|tira|remove|limpa|esvazia)\b/.test(said)) return false;
  if (/\bquanto (?:eu )?vou pagar\b|\bquanto (?:ta|esta) dando\b/.test(said)) return true;
  return /\b(?:sacola|sacolinha|carrinho|cesta)\b/.test(said) && /\b(?:quanto|total|valor|deu|soma|resumo)\b/.test(said);
}
