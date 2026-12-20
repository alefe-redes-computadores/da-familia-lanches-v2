# ONE catalog integration handoff (C08)
Branch isolated; Claude owns integration into Home, search suggestions, catalog UI and eventual PR.
Existing source: useCatalog() supplies products/addons/loading; availableAddonsForProduct from src/lib/catalog.ts; addonPolicy and productGroupConfiguration / inspectProductSelections are canonical. Do not infer a complete ingredient list from a name/description, or treat a text-mentioned drink as stock. Pass an actually loaded snapshot revision, and verified completeness only when the catalog source proves the full composition.
Use adaptCatalogKnowledge(products, addons, revision, {eligibleAddons: (p,a) => {
  const overall = addonPolicy(p)
  const config = productGroupConfiguration(p)
  return eligibleAddonsWithWitness(availableAddonsForProduct(p,[...a]), {
    valid: overall.valid && config.valid, min: overall.min, max: overall.max, groups:config.groups
  }, ids => inspectProductSelections(p,ids).valid)
}, permittedRemovals: p => p.removableIngredients ?? [], completeCompositionIds: verifiedIds})
Memoize buildCatalogKnowledgeIndex on the actual snapshot, not per keystroke.
Only handle the explicit relation syntax with searchCatalogRelations; preserve rankCatalogProducts for ordinary SKU/term search. For explicit negative queries, no broad fallback may reintroduce excluded ingredient. If no reliable match, show uncertainty and team contact. Distinct result labels via catalogRelationLabel; unit add-on price is not the configured total and must be revalidated on selection.
Do not imply allergy safety. Existing photos and product cards stay authoritative. Do not introduce another search box or assistant. No extra network per query. Gate on current reconciled UI at 320/360/390/412/desktop plus Android keyboard and state restore.