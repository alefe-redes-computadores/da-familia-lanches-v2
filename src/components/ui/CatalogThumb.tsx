"use client";

import type { CSSProperties } from "react";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { thumbSources } from "@/lib/catalogThumb";

type Props = {
  product: { image: string; thumbImage?: string };
  /** Imagem editorial (campanha) com prioridade sobre a miniatura. */
  override?: string | null;
  alt: string;
  sizes: string;
  className?: string;
  priority?: boolean;
  quality?: number;
  style?: CSSProperties;
};

/** Miniatura com reserva automática na foto grande; sem `thumbImage` se comporta como `CatalogImage`. */
export function CatalogThumb({ product, override, ...rest }: Props) {
  return <CatalogImage {...thumbSources(product, override)} {...rest} />;
}
