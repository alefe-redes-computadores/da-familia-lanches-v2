"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import {
  mergeCategories,
  normalizeRemoteCategoryRecord,
  type CatalogCategory,
} from "@/lib/catalogCategories";
import {
  seededPublicCatalog,
  subscribePublicCatalog,
} from "@/lib/publicCatalogClient";
import { CatalogSeedContext } from "@/lib/catalogSeedContext";

const objectData = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export function useCatalogCategories() {
  const seed = useContext(CatalogSeedContext);
  const [snapshot, setSnapshot] = useState(() => seededPublicCatalog(seed));

  useEffect(() => subscribePublicCatalog(setSnapshot), []);

  const remote = useMemo(
    () =>
      (Array.isArray(snapshot.payload?.categories)
        ? snapshot.payload.categories
        : []
      )
        .map((item) =>
          normalizeRemoteCategoryRecord(
            String(item?.id ?? ""),
            objectData(item?.data),
          ),
        )
        .filter((item): item is CatalogCategory => Boolean(item)),
    [snapshot.payload],
  );

  const categories = useMemo(() => mergeCategories(remote), [remote]);
  const activeCategories = useMemo(
    () => categories.filter((category) => category.active),
    [categories],
  );

  return {
    categories,
    activeCategories,
    loading: !snapshot.ready,
    source: remote.length ? ("remote" as const) : ("fallback" as const),
    remoteCategories: remote.length,
  };
}
