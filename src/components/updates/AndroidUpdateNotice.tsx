'use client';
import { useEffect, useState } from 'react';
import {DflButton} from '@/components/ui/DflButton';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { BellRing, X } from 'lucide-react';
import type { AndroidFlavor, VerifiedAndroidRelease } from '@/lib/android-updates/policy';
import {
  readReleaseAlertEnabled, rememberAnnouncedBuild,
  shouldAnnounceVerifiedRelease, UPDATE_ALERT_PREF_CHANGED,
} from '@/lib/android-updates/alertPrefs';
import styles from './AndroidUpdateNotice.module.css';

type ResponsePayload = { ok?: boolean; app?: string; available?: boolean; release?: VerifiedAndroidRelease | null };
const CHECK_MS = 20 * 60 * 1000;
/** Um unico observador local, sem push remoto nem monitoramento Android em segundo plano. */
export function AndroidUpdateNotice({ app }: { app: AndroidFlavor }) {
  const [notice,setNotice]=useState<{app:AndroidFlavor;build:number}|null>(null);
  const [mounted,setMounted]=useState(false);
  useEffect(()=>{
    let disposed=false,checkedAt=0;
    let pending:AbortController|null=null;
    let timer:number|undefined;
    const cancel=()=>{
      pending?.abort();pending=null;
      window.clearTimeout(timer);
    };
    setMounted(true);
    const check=async(force=false)=>{
      if(disposed||!readReleaseAlertEnabled(app)||pending||!navigator.onLine||document.visibilityState!=="visible"||(!force&&checkedAt>0&&Date.now()-checkedAt<CHECK_MS))return;
      const controller=new AbortController();pending=controller;checkedAt=Date.now();
      timer=window.setTimeout(()=>controller.abort(),10_000);
      try{
        const response=await fetch(`/api/updates/android?app=${app}`,{cache:"no-store",signal:controller.signal});
        if(!response.ok)return;
        const data=await response.json() as ResponsePayload;
        const release=data.available === true ? data.release||null:null;
        if(disposed||controller.signal.aborted||pending!==controller||data.ok!==true||data.app!==app||!shouldAnnounceVerifiedRelease(app,release))return;
        rememberAnnouncedBuild(app, release!.build);
        setNotice({app,build:release!.build});
      }catch{/* No false release or network-error notification. */}
      finally{
        if(pending===controller){pending=null;window.clearTimeout(timer);}
      }
    };
    const onVisible=()=>{if(document.visibilityState==="visible")void check();};
    const onPref=(event:Event)=>{
      const target=(event as CustomEvent<AndroidFlavor>).detail;
      if(target&&target!==app)return;
      cancel();setNotice(null);checkedAt=0;void check(true);
    };
    void check(true);
    document.addEventListener("visibilitychange",onVisible);
    window.addEventListener("online",onVisible);
    window.addEventListener(UPDATE_ALERT_PREF_CHANGED,onPref);
    return()=>{
      disposed=true;cancel();
      document.removeEventListener("visibilitychange",onVisible);
      window.removeEventListener("online",onVisible);
      window.removeEventListener(UPDATE_ALERT_PREF_CHANGED,onPref);
    };
  },[app]);
  const build=notice?.app===app?notice.build:null;
  if(!mounted||build===null)return null;
  return createPortal(<aside className={styles.notice} data-app={app} role="status" aria-label="Nova versão Android certificada">
    <BellRing aria-hidden="true" size={19}/>
    <div><strong>Novo APK certificado · versão {build}</strong><span>Confira se é mais recente que o instalado.</span>
      <Link href={app === 'admin' ? '/admin/atualizacoes' : '/atualizacoes'} onClick={() => setNotice(null)}>Ver atualizações</Link></div>
    <DflButton variant="icon" onClick={() => setNotice(null)} aria-label="Dispensar aviso desta versão"><X size={18} aria-hidden="true"/></DflButton>
  </aside>, document.body);
}
