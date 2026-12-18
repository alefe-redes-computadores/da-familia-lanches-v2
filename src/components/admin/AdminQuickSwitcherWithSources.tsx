"use client";

import type { ComponentProps } from "react";
import { AdminQuickSwitcher } from "./AdminQuickSwitcher";
import { useAdminSearchSources } from "./useAdminSearchSources";

type Props = Omit<ComponentProps<typeof AdminQuickSwitcher>, "products" | "coupons">;

// So existe na tela depois que a busca foi aberta pela primeira vez: antes disso o painel nao carrega
// cardapio nem cupons so por causa da busca.
export function AdminQuickSwitcherWithSources(props: Props) {
  const { products, coupons } = useAdminSearchSources(props.open);
  return <AdminQuickSwitcher {...props} products={products} coupons={coupons} />;
}
