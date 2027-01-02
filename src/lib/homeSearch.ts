/** Motor de busca da vitrine (frase, "sem X", grafia, apelidos): só é baixado quando a pessoa vai buscar. */
export { didYouMean, rankCatalogProducts, restrictionSearch, searchNotAProduct } from "@/lib/catalogSearch";
export { suggestCatalogQueries } from "@/lib/catalogSearchRecovery";
export { isCatalogRelationQuery, searchCatalogRelations } from "@/lib/one/catalogKnowledge";
export { recoverIntentSearch, searchByIntent } from "@/lib/baoAdvisor";
export { applyAliases } from "@/lib/baoKnowledge";
export { readBaoPeople } from "@/lib/baoPeople";
export { searchPreferences } from "@/lib/searchPreferences";
