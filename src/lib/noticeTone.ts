/** Escolhe o tom do aviso padrão a partir do texto de resultado (usado onde a tela só guarda a mensagem). */
export function noticeTone(text: string): "error" | "success" {
  return /falha|erro|inválid|não foi|não pôde|obrigatóri|informe|precisa|não pode|indispon/i.test(text) ? "error" : "success";
}
