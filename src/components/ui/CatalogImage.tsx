"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import {ImageOff} from "lucide-react";
import styles from "./CatalogImage.module.css";
import { resilientMediaSource, cdnReadCandidates } from "@/lib/mediaReference";
import { legacyMediaBackup, mediaFallbacks } from "@/lib/legacyMediaReference";

type Props = {
  src: string;
  alt: string;
  fallbackSrc?: string;
  className?: string;
  sizes: string;
  priority?: boolean;
  quality?: number;
  style?: CSSProperties;
};

export function CatalogImage(props:Props){
  const source=String(props.src||"").trim();
  const fallback=String(props.fallbackSrc||"").trim();
  return source?<CatalogImageResolved key={JSON.stringify([source,fallback])} {...props}/>:null;
}

function CatalogImageResolved({
  src,
  alt,
  fallbackSrc,
  className,
  sizes,
  priority = false,
  quality = 72,
  style,
}: Props) {
  const source = String(src || "").trim();
  const backup = legacyMediaBackup(source);
  const preferred = resilientMediaSource(backup);
  const directRemote = /^https:\/\/raw\.githubusercontent\.com\//i.test(source) || preferred !== source;
  const originalCandidates = cdnReadCandidates(mediaFallbacks(preferred,backup,source), backup);
  const requestedFallback=String(fallbackSrc||"").trim();
  const fallback=requestedFallback===source?"":requestedFallback;
  const fallbackBackup=legacyMediaBackup(fallback);
  const candidates = [...new Set([...originalCandidates,...(fallback?cdnReadCandidates(mediaFallbacks(resilientMediaSource(fallbackBackup),fallbackBackup,fallback),fallbackBackup):[])])];
  const [step,setStep]=useState(0);
  const displaySource=candidates[step];
  if(!displaySource)return <span className={[styles.unavailable,className].filter(Boolean).join(" ")} style={style} role={alt?"img":undefined} aria-label={alt?alt+" — imagem indisponível":undefined} aria-hidden={alt?undefined:true}><ImageOff size={22} aria-hidden="true"/></span>;

  return (
    <Image
      key={displaySource}
      src={displaySource}
      onError={()=>setStep(current=>current===step&&current<candidates.length?current+1:current)}
      alt={alt}
      className={className}
      width={720}
      height={540}
      sizes={sizes}
      quality={quality}
      priority={priority}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      unoptimized={directRemote}
      style={{ width: "100%", height: "100%", objectFit: "cover", ...style }}
    />
  );
}
