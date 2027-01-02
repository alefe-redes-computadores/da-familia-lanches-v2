"use client";

import { useCatalogState } from "@/components/admin/catalog/useCatalogState";
import { useCatalogInsights } from "@/components/admin/catalog/useCatalogInsights";
import { useCatalogMaintenance } from "@/components/admin/catalog/useCatalogMaintenance";
import { useCatalogProductEditor } from "@/components/admin/catalog/useCatalogProductEditor";
import { useCatalogCategoryActions } from "@/components/admin/catalog/useCatalogCategoryActions";
import { useCatalogAddonActions } from "@/components/admin/catalog/useCatalogAddonActions";
import { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";
import { CatalogAdminView } from "@/components/admin/catalog/CatalogAdminView";

export function CatalogAdmin() {
  const s0 = useCatalogState();
  const s1 = useCatalogInsights(s0);
  const s2 = useCatalogMaintenance(s1);
  const s3 = useCatalogProductEditor(s2);
  const s4 = useCatalogCategoryActions(s3);
  const s5 = useCatalogAddonActions(s4);
  const model = useCatalogSheets(s5);
  return <CatalogAdminView model={model} />;
}

// DFL-R35-ADMIN-CONVERSION
