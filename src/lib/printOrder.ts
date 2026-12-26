import { buildThermalReceiptHtml, type ThermalPaperProfile } from "./thermalReceipt";

/** Abre prévia de bobina; impressão automática fica DESLIGADA até validar o hardware. */
export const imprimirPedido = (pedido: unknown, example = false) => {
  const janela = window.open("", "_blank", "width=480,height=850");
  if (!janela) {
    void import("@/components/ui/confirmAction").then(({ confirmAction }) => confirmAction({ title: "Prévia bloqueada", text: "O navegador bloqueou a prévia. Permita pop-ups para imprimir o pedido.", confirm: "Entendi", cancel: null }));
    return;
  }
  // Não há impressão ou fechamento temporizado: quem opera confere e imprime.
  let paper: ThermalPaperProfile = "58";
  try { if(window.localStorage.getItem("dfl:print-paper-v1")==="80")paper="80"; } catch { /* fallback to 58 */ }
  const html = buildThermalReceiptHtml(pedido, paper, {example,rememberPaper:true});
  janela.document.open();
  janela.document.write(html);
  janela.document.close();
};

/** Synthetic data only. Never touches orders, stock, finance, or messaging. */
export const imprimirPedidoExemplo = () => imprimirPedido({
 id:"DFL-TESTE-0001",userName:"Cliente de exemplo",userPhone:"Telefone de exemplo",tipoEntrega:"delivery",status:"Em Produção",
 deliverySnapshot:{street:"Rua de exemplo",number:"123",district:"Bairro de exemplo",complement:"Portão azul",reference:"Ao lado da praça (fictício)"},
 itens:[{name:"Lanche de teste",quantity:2,price:20,selectedAddons:[{name:"Queijo adicional",price:2}],observation:"Sem cebola"},{name:"Bebida de teste",quantity:1,price:6,selectedAddons:[],observation:""}],
 observacao:"Teste — não entregar",subtotal:50,taxaEntrega:5,total:55,metodoPagamento:"dinheiro",trocoPara:60
},true);
