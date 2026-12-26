"use client";
import type { ReactNode, ButtonHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import styles from "./DflForm.module.css";

/** Primitivas compartilhadas de formulário (Design DNA ONE). Uma só origem para campos, seções, segmentados,
 *  linhas de ação e barra de rodapé: telas novas e antigas devem consumir estas peças, não criar CSS próprio. */
export const dflInput = styles.input;
export const dflFieldPair = styles.fieldPair;

export function DflField({label,hint,error,aside,children,className}:{label:string;hint?:ReactNode;error?:ReactNode;aside?:ReactNode;children:ReactNode;className?:string}){
  return <label className={`${styles.field} ${className??""}`} data-invalid={Boolean(error)}>
    <span className={styles.fieldLabel}><span>{label}</span>{aside}</span>
    {children}
    {error?<small className={styles.fieldError} role="alert">{error}</small>:hint?<small className={styles.fieldHint}>{hint}</small>:null}
  </label>;
}

export function DflSection({title,action,children,className}:{title?:string;action?:ReactNode;children:ReactNode;className?:string}){
  return <section className={`${styles.section} ${className??""}`}>
    {(title||action)&&<header className={styles.sectionHead}>{title&&<h3>{title}</h3>}{action}</header>}
    {children}
  </section>;
}

export function DflSegmented<T extends string>({value,onChange,options,label}:{value:T;onChange:(v:T)=>void;label:string;options:{value:T;title:string;subtitle?:string;icon?:ReactNode;disabled?:boolean}[]}){
  return <div className={styles.segmented} role="group" aria-label={label}>
    {options.map(o=><button type="button" key={o.value} disabled={o.disabled} data-active={value===o.value} aria-pressed={value===o.value} onClick={()=>onChange(o.value)}>
      {o.icon}<b>{o.title}</b>{o.subtitle&&<small>{o.subtitle}</small>}
    </button>)}
  </div>;
}

/** Escolha opcional em pílulas: tocar de novo desmarca. */
export function DflChips<T extends string>({label,value,onChange,options}:{label:string;value:T|"";onChange:(v:T|"")=>void;options:readonly {value:T;label:string}[]}){
  return <div className={styles.chips} role="group" aria-label={label}>
    <span className={styles.fieldLabel}>{label}</span>
    <div>{options.map(o=><button type="button" key={o.value} data-active={value===o.value} aria-pressed={value===o.value} onClick={()=>onChange(value===o.value?"":o.value)}>{o.label}</button>)}</div>
  </div>;
}

export function DflLinkButton({children,...rest}:ButtonHTMLAttributes<HTMLButtonElement>){
  return <button type="button" {...rest} className={`${styles.link} ${rest.className??""}`}>{children}</button>;
}

/** Linha de ação com ícone à esquerda e ação à direita; com `expandable`, vira divulgação progressiva. */
export function DflRow({icon,title,detail,action,onClick,expanded,children}:{icon?:ReactNode;title:string;detail?:ReactNode;action?:ReactNode;onClick?:()=>void;expanded?:boolean;children?:ReactNode}){
  const content=<>{icon&&<span className={styles.rowIcon} aria-hidden="true">{icon}</span>}<span className={styles.rowCopy}><b>{title}</b>{detail&&<small>{detail}</small>}</span>{action&&<span className={styles.rowAction}>{action}</span>}{expanded!==undefined&&<ChevronDown size={18} className={expanded?styles.rotated:""} aria-hidden="true"/>}</>;
  return <div className={styles.rowWrap}>
    {onClick?<button type="button" className={styles.row} onClick={onClick} aria-expanded={expanded}>{content}</button>:<div className={styles.row}>{content}</div>}
    {expanded&&children}
  </div>;
}

export function DflStepper({steps,current}:{steps:string[];current:number}){
  return <ol className={styles.stepper} aria-label={`Etapa ${current} de ${steps.length}`}>
    {steps.map((s,i)=><li key={s} data-state={i+1===current?"current":i+1<current?"done":"todo"} aria-current={i+1===current?"step":undefined}><i>{i+1}</i><span>{s}</span></li>)}
  </ol>;
}

/** Rodapé fixo da etapa: resumo curto à esquerda e ação principal única à direita. */
export function DflFooterBar({summary,children,note}:{summary?:ReactNode;children:ReactNode;note?:ReactNode}){
  return <footer className={styles.footer}>{note&&<p className={styles.footerNote} role="status">{note}</p>}<div className={styles.footerRow}>{summary&&<div className={styles.footerSummary}>{summary}</div>}<div className={styles.footerAction}>{children}</div></div></footer>;
}
