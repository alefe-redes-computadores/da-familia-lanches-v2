"use client";

import { ModalBase } from "./ModalBase";
import { useUIStore } from "@/store/ui";
import { DflButton } from "./DflButton";
import styles from "./TermsModal.module.css";

export function TermsModal() {
  const closeModal = useUIStore((s) => s.closeModal);
  const currentYear = new Date().getFullYear();

  return (
    <ModalBase title="Política de Privacidade 🔒" onClose={closeModal}>
      <div className={styles.body}>
        <p className={styles.updated}>
          Última atualização: {new Date().toLocaleDateString()}
        </p>

        <section className={styles.section}>
          <h3 className={styles.heading}>1. Introdução</h3>
          <p>A Da Família Lanches valoriza sua privacidade. Esta política explica como coletamos, utilizamos, protegemos e compartilhamos seus dados pessoais ao usar nosso site e serviços.</p>
        </section>

        <section className={styles.section}>
          <h3 className={styles.heading}>2. Dados coletados</h3>
          <ul className={styles.list}>
            <li>Informações fornecidas pelo usuário: nome, e-mail, telefone e endereço.</li>
            <li>Dados de pedidos: itens escolhidos, valores, quantidades e horários.</li>
            <li>Dados técnicos: IP, tipo de navegador e cookies de sessão.</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h3 className={styles.heading}>3. Finalidade do uso</h3>
          <ul className={styles.list}>
            <li>Processar e entregar seus pedidos.</li>
            <li>Manter histórico e facilitar compras futuras.</li>
            <li>Melhorar a experiência e personalizar promoções.</li>
            <li>Cumprir obrigações legais e fiscais.</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h3 className={styles.heading}>4. Compartilhamento</h3>
          <p>Não vendemos seus dados. Compartilhamos apenas com:</p>
          <ul className={styles.list}>
            <li>Parceiros de pagamento e logística (para a entrega acontecer).</li>
            <li>Serviços de tecnologia (Firebase/Google) para armazenamento seguro.</li>
            <li>Autoridades competentes, se exigido por lei.</li>
          </ul>
        </section>

        <section className={styles.section}>
          <h3 className={styles.heading}>5. Cookies</h3>
          <p>Usamos cookies para lembrar seu carrinho e manter seu login ativo. Você pode desativar no navegador, mas o site pode não funcionar corretamente.</p>
        </section>

        <section className={styles.section}>
          <h3 className={styles.heading}>6. Seus Direitos (LGPD)</h3>
          <p>Você pode solicitar acesso, correção ou exclusão dos seus dados a qualquer momento entrando em contato conosco.</p>
        </section>

        <div className={styles.footer}>
          <p>Dúvidas? Envie e-mail para <strong>contato@dafamilialanches.com.br</strong></p>
          <p>© {currentYear} Da Família Lanches</p>
        </div>
        
        <DflButton variant="primary" surface="light" className={styles.accept} onClick={closeModal}>Entendi e concordo</DflButton>
      </div>
    </ModalBase>
  );
}
