"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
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

export function CatalogImage({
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
  const sourceKey=source+"|"+fallback;
  const [failedSource,setFailedSource] = useState({source:"",step:0});
  const step = failedSource.source === sourceKey ? Math.min(failedSource.step,candidates.length-1) : 0;
  const displaySource = candidates[step];
  if (!source) return null;

  return (
    <Image
      src={displaySource}
      onError={() => { if (step+1 < candidates.length) setFailedSource({source:sourceKey,step:step+1}); }}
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
