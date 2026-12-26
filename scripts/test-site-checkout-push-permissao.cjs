const fs=require('fs');const s=fs.readFileSync('src/components/ui/CheckoutNoticeChannels.tsx','utf8');
if(!/Promise\.race\(\[Notification\.requestPermission\(\)/.test(s)) throw new Error('pedido de permissao precisa de tempo limite (antes travava em "Conferindo")');
if(!/setPermissionBusy\(false\)/.test(s.split('const sync=')[1].split('sync();')[0])) throw new Error('voltar ao app deve liberar o botao de permissao');
if(!/Aguardando sua resposta/.test(s)||/permissionBusy\?"Conferindo/.test(s)) throw new Error('botao de permissao deve dizer "Aguardando sua resposta" e nao "Conferindo"');
if(!/A janela de permissão não respondeu/.test(s)) throw new Error('sem resposta, o cliente precisa de orientacao clara');
console.log('Checkout: permissao de notificacao nao trava OK');
