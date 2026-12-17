"use client";
import { DflButton } from "@/components/ui/DflButton";
import { Component, type ReactNode } from "react";
import { ModalBase } from "./ModalBase";
import styles from "./RewardsModal.module.css";
export class RewardsBoundary extends Component<{children:ReactNode;onClose:()=>void},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){
  if(!this.state.failed)return this.props.children;
  return <ModalBase title="Fidelidade Da Família" onClose={this.props.onClose}><div className={styles.body}><section className={styles.pending} role="alert"><strong>Não foi possível abrir a fidelidade agora</strong><p>Você pode fechar esta tela e continuar navegando. Seus registros não foram alterados por esta tentativa.</p><DflButton variant="primary" surface="light" type="button" className={styles.useBenefit} onClick={()=>this.setState({failed:false})}>Tentar novamente</DflButton></section></div></ModalBase>;
 }
}
