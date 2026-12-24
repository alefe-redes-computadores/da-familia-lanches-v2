"use client";
import { DflButton } from "@/components/ui/DflButton";

import { ModalBase } from "./ModalBase";
import { useUIStore } from "@/store/ui";
import { useAuthStore } from "@/store/auth.store";
import { useCustomerOrderStats } from "@/hooks/useCustomerOrderStats";
import { useCustomerRewards } from "@/hooks/useCustomerRewards";
import { rewardIsExpired, type CustomerReward } from "@/lib/rewards";
import {useState} from "react";
import { setRetentionIntent,useRetentionIntent } from "@/lib/customerEmail/retentionIntent";
import { Check,Tag } from "lucide-react";
import styles from "./RewardsModal.module.css";

const money = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const benefit = (reward: CustomerReward) =>
  reward.discountType === "percent" ? `${reward.discountValue}% de desconto` : `${money(reward.discountValue)} de desconto`;

const expiry = (reward: CustomerReward) =>
  reward.expiresAt ? reward.expiresAt.toDate().toLocaleDateString("pt-BR") : "sem vencimento";

export function RewardsModal() {
  const closeModal = useUIStore((s) => s.closeModal);
  const selection=useRetentionIntent();
  const showCartToast=useUIStore(s=>s.showCartToast);
  const currentUser = useAuthStore((s) => s.currentUser);
  const stats = useCustomerOrderStats();
  const rewards = useCustomerRewards();
  const [selectionNotice,setSelectionNotice]=useState("");
  const choose=(reward:CustomerReward)=>{
    if(useAuthStore.getState().currentUser?.uid!==currentUser?.uid||rewards.walletLoading||rewards.error)return;
    if(reward.used||rewardIsExpired(reward)){setSelectionNotice("Este benefício precisa ser conferido novamente.");return;}
    setRetentionIntent(reward.code);closeModal();showCartToast({title:"Benefício selecionado",message:"Continue escolhendo seus lanches. O desconto será validado no checkout."});
  };

  const progress = rewards.config.everyOrders > 0 ? stats.completed % rewards.config.everyOrders : 0;
  const remaining = progress === 0 && stats.completed > 0
    ? rewards.config.everyOrders
    : Math.max(1, rewards.config.everyOrders - progress);
  const progressPercent = rewards.config.everyOrders > 0
    ? Math.min(100, (progress / rewards.config.everyOrders) * 100)
    : 0;

  return (
    <ModalBase title="Fidelidade Da Família" onClose={closeModal}>
      <div className={styles.body}>
        {!currentUser ? (
          <div className={styles.empty}><strong>Entre para ver sua fidelidade</strong><p>Seus benefícios ficam vinculados à sua conta.</p></div>
        ) : (
          <>
            {stats.loading||stats.error||!stats.initialized ? <section className={styles.pending}><strong>Histórico {stats.loading?"em consulta":"a confirmar"}</strong><p>{stats.error||"Estamos confirmando seus pedidos finalizados."}</p>{stats.error&&<DflButton variant="secondary" surface="light" onClick={stats.retry}>Atualizar histórico</DflButton>}</section> : <section className={styles.hero}><span>Pedidos finalizados</span><strong>{stats.completed}</strong><p>Somente pedidos realmente concluídos entram na campanha.</p></section>}

            {rewards.configLoading||rewards.configError ? <section className={styles.pending}><strong>Campanha {rewards.configLoading?"em consulta":"a confirmar"}</strong><p>{rewards.configError||"Carregando as condições atuais."} Seus benefícios já recebidos continuam na carteira.</p>{rewards.configError&&<DflButton variant="secondary" surface="light" disabled={rewards.configLoading} onClick={rewards.retryConfig}>{rewards.configLoading?"Atualizando…":"Atualizar campanha"}</DflButton>}</section> : rewards.config.active ? (
              <section key="campaign" className={styles.campaign}>
                <div><span>Campanha ativa</span><strong>{rewards.config.title}</strong><p>{rewards.config.description}</p></div>
                {!stats.loading&&!stats.error&&stats.initialized?<><div className={styles.progress} role="progressbar" aria-label="Progresso até o próximo benefício" aria-valuemin={0} aria-valuemax={rewards.config.everyOrders} aria-valuenow={progress}>{rewards.config.everyOrders>0&&rewards.config.everyOrders<=12?Array.from({length:rewards.config.everyOrders},(_,i)=><i key={i} data-done={i<progress}/>):<b style={{ width: `${progressPercent}%` }} />}</div><em className={styles.count}>{progress} de {rewards.config.everyOrders}</em><small>{remaining} pedido{remaining === 1 ? "" : "s"} finalizado{remaining === 1 ? "" : "s"} até o próximo benefício.</small></>:<small>Progresso a confirmar.</small>}
              </section>
            ) : (
              <section className={styles.pending}><span>Fidelidade</span><strong>Nenhuma campanha ativa no momento</strong><p>Seus pedidos e benefícios continuam na sua conta.</p></section>
            )}

            {rewards.walletLoading&&<section className={styles.pending} role="status" aria-busy="true"><strong>Carregando seus benefícios…</strong><p>Seu histórico e as condições da campanha podem ser consultados enquanto isso.</p></section>}
            {selectionNotice&&<p className={styles.selectionNotice} role="status">{selectionNotice}</p>}
            {rewards.error && <section className={styles.pending} role="status"><strong>Benefícios a confirmar</strong><p>{rewards.error} Confira novamente antes de usar um benefício.</p><DflButton variant="primary" surface="light" type="button" className={styles.useBenefit} onClick={rewards.retry}>Atualizar benefícios</DflButton></section>}
            {!rewards.walletLoading&&!rewards.error&&rewards.available.length===0&&<section className={styles.info}><strong>Nenhum benefício disponível agora</strong><p>Continue acompanhando sua fidelidade. Novos benefícios aparecem aqui quando forem liberados.</p></section>}
            {!rewards.walletLoading&&rewards.available.length > 0 && (
              <section className={styles.rewardSection}>
                <div className={styles.sectionTitle}><strong>{rewards.error?"Últimos benefícios conhecidos":"Benefícios disponíveis"}</strong><span>{rewards.available.length}</span></div>
                <div className={styles.rewardList}>
                  {rewards.available.map((reward) => (
                    <article className={styles.rewardCard} key={reward.id}>
                      <div><span>{benefit(reward)}</span><strong>{reward.title}</strong><p>{reward.description}</p></div>
                      <div className={styles.code}><small>Benefício pessoal</small><b>{reward.code}</b></div>
                      <DflButton variant="primary" surface="light" type="button" className={styles.useBenefit} disabled={Boolean(rewards.error)} onClick={()=>choose(reward)}>{selection===reward.code?<Check size={16}/>:<Tag size={16}/>} {selection===reward.code?"Selecionado":"Usar benefício"}</DflButton>
                      <footer><span>{reward.expiresAt?`Válido até ${expiry(reward)}`:"Sem vencimento"}</span>{reward.minOrder > 0 && <span>Pedido mínimo {money(reward.minOrder)}</span>}</footer>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <details className={styles.info}><summary>Histórico de recompensas</summary><dl className={styles.stats}>
              <div><dt>Pedidos pelo Site</dt><dd>{stats.loading||stats.error||!stats.initialized?"—":stats.total}</dd></div>
              <div><dt>Benefícios usados</dt><dd>{rewards.walletLoading||rewards.error?"—":rewards.used.length}</dd></div>
              <div><dt>Benefícios vencidos</dt><dd>{rewards.walletLoading||rewards.error?"—":rewards.expired.length}</dd></div>
            </dl></details>

            <details className={styles.info}><summary>Como funciona</summary><p>Benefícios de frequência são liberados pelos pedidos finalizados. Ofertas de retorno recebidas por e-mail também ficam nesta carteira, vinculadas à sua conta. Escolha um benefício para usar no checkout; não são cumulativos.</p></details>
          </>
        )}
      </div>
    </ModalBase>
  );
}
