/**
 * Para onde os links de ação apontam. A homologação nunca leva ao app, ao painel ou ao site reais;
 * em produção os endereços são os de sempre.
 */
export const PRODUCTION_LINKS = { site: "https://dafamilialanches.com.br", admin: "https://admin.dafamilialanches.com.br", appPackage: "com.dfl.entregas", appScheme: "dflentregas" } as const;
export const HML_LINKS = { site: "https://dfl-site-tracking-hml.vercel.app", admin: "https://dfl-site-tracking-hml.vercel.app", appPackage: "com.dfl.entregas.hml", appScheme: "dflentregashml" } as const;
export const environmentLinks = (homologation: string | undefined) => (homologation === "1" ? HML_LINKS : PRODUCTION_LINKS);
/** O Next troca o literal process.env.NEXT_PUBLIC_* na construção; em bundles de laboratório `process` pode não existir. */
export const LINKS = environmentLinks(typeof process !== "undefined" ? process.env.NEXT_PUBLIC_DFL_TRACKING_HOMOLOGATION : undefined);
