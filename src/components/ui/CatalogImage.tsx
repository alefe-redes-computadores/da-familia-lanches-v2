"use client";

import Image from "next/image";
import { useState, type CSSProperties } from "react";
import { resilientMediaSource } from "@/lib/mediaReference";

type Props = {
  src: string;
  alt: string;
  className?: string;
  sizes: string;
  priority?: boolean;
  quality?: number;
  style?: CSSProperties;
};

export function CatalogImage({
  src,
  alt,
  className,
  sizes,
  priority = false,
  quality = 72,
  style,
}: Props) {
  const source = String(src || "").trim();
  const directRemote = /^https:\/\/raw\.githubusercontent\.com\//i.test(source) || /^\/api\/public\/media\/catalog\/[a-z0-9-]{1,56}-[a-f0-9]{12}\.webp$/.test(source);

  const [failedSource,setFailedSource] = useState("");
  const preferred = resilientMediaSource(source);
  const displaySource = failedSource === source ? source : preferred;
  if (!source) return null;

  return (
    <Image
      src={displaySource}
      onError={() => { if (displaySource !== source) setFailedSource(source); }}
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
