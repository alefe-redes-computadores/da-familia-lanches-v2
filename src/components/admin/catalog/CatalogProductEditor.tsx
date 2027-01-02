"use client";

/** Editor de produto em etapas. */
import { Check, Circle } from "lucide-react";
import { plural } from "@/lib/plural";
import { AdminNumberField } from "@/components/admin/ui/AdminNumberField";
import { X, Pencil, Star, LayoutGrid, SlidersHorizontal, ChevronDown } from "lucide-react";
import { CatalogImage } from "@/components/ui/CatalogImage";
import { AdminSwitch } from "@/components/admin/ui/AdminSwitch";
import { AdminDateField } from "@/components/admin/ui/AdminDateField";
import styles from "@/components/admin/CatalogAdmin.module.css";
import { AdminChoiceSelect as ChoicePicker } from "@/components/admin/ui/AdminChoiceSelect";
import { ComboComponentsEditor } from "@/components/admin/ComboComponentsEditor";
import { OfferConference } from "@/components/admin/OfferConference";
import { checkOffer } from "@/lib/offerCheck";
import { ingredientsFromDescription } from "@/lib/catalogCompleteness";
import { addonPolicyHint } from "@/lib/catalogAddonPolicy";
import { AddonGroupsEditor } from "@/components/admin/AddonGroupsEditor";
import { CatalogRemovalOptions } from "@/components/admin/CatalogRemovalOptions";
import { haptic } from "@/lib/haptics";
import { ProductEditorStep, promoMetrics, money, parseMoneyInput, slugify, moneyTyping, moneyDraft } from "@/components/admin/catalog/catalogShared";
import type { useCatalogSheets } from "@/components/admin/catalog/useCatalogSheets";

import { pausedComponents, pausedReason } from "@/lib/comboAvailability";
import { DraftOffer } from "@/components/admin/DraftOffer";

export function CatalogProductEditor({ model }: { model: ReturnType<typeof useCatalogSheets> }) {
  const { products, addons, categories, productDraft, setProductDraft, productMode, busy, imageUploading, advancedProduct, setAdvancedProduct, showAddonChoices, setShowAddonChoices, productStep, setProductStep, saveProductBusy, productPhotoInputRef, productBaseline, recoverableDraft, recoverDraft, discardDraft, categoryOptions, closeProductEditor, uploadProductImage, saveProduct, productSheetRef } = model;
  const suspended = productDraft ? pausedComponents(productDraft, new Map(products.map((item) => [item.id, item]))) : [];
  return <>
      {productDraft && productMode && <div className={styles.overlay} onMouseDown={(event) => { if (event.target === event.currentTarget) void closeProductEditor(); }}>
      <section ref={productSheetRef} className={styles.editor} data-product-step={productStep} role="dialog" aria-modal="true" aria-label={productMode === "create" ? "Novo produto" : "Editar produto"}>
        <div className={styles.editorHead}><div><span>{productMode === "create" ? "Novo produto" : "Editar produto"}</span><h3>{productMode === "create" ? "Cadastrar item" : productDraft.name}</h3>{JSON.stringify(productDraft) !== productBaseline.current && <small className={styles.draftStatus} role="status">Alterações não salvas</small>}</div><button type="button" aria-label="Fechar editor" onClick={() => { haptic("step"); void closeProductEditor(); }}><X size={18} aria-hidden="true"/></button></div>
        {/* DFL-R95-MACRO: orientacao de progresso sem ignorar validacoes. */}
        <div className={styles.r95EditorProgress} role="status" aria-live="polite">
          <span>{productStep === "essencial" ? "Nome, descrição, categoria e foto" : productStep === "conteudo" ? (productDraft.bundleItems.length ? "Ingredientes e componentes do combo" : "Ingredientes, retiradas e acompanhamento") : productStep === "venda" ? "Preço, ofertas e adicionais" : "Ajustes avançados e conferência"}</span>
        </div>
        <nav className={styles.editorSteps} aria-label="Etapas do produto">
          {([["essencial", "Essencial"], ["conteudo", "Conteúdo"], ["venda", "Venda"], ["opcoes", "Opções"]] as Array<[ProductEditorStep, string]>).map(([step, label]) => <button type="button" key={step} data-active={productStep === step} onClick={() => { haptic("step"); if (step === "opcoes") setAdvancedProduct(true); setProductStep(step); }}><span>{label}</span></button>)}
        </nav>
        <div className={styles.editorScroll}>
        <div className={styles.editorLivePreview} aria-label="Prévia do produto no cardápio">
          <button type="button" className={styles.livePreviewMedia} disabled={imageUploading}
            aria-label={productDraft.image.trim() ? "Trocar foto do produto" : "Selecionar foto do produto"}
            title="Toque para escolher a foto" onClick={() => productPhotoInputRef.current?.click()}>
            {productDraft.image.trim() ? <CatalogImage src={productDraft.image} alt="" sizes="92px" quality={65}/> : <span>Sem foto</span>}
            <span className={styles.r294PhotoHint} aria-hidden="true"><Pencil size={14} aria-hidden="true"/></span>
          </button>
          <div className={styles.livePreviewCopy}>
            <span>Como o cliente verá</span>
            <strong>{productDraft.name.trim() || "Nome do produto"}</strong>
            <small>{productDraft.description.trim() || "A descrição aparecerá aqui."}</small>
            <div>{promoMetrics(productDraft.price, productDraft.oldPrice) && <s>{money(promoMetrics(productDraft.price, productDraft.oldPrice)!.oldPrice)}</s>}
              <b>{parseMoneyInput(productDraft.price) === null ? "Preço não definido" : money(parseMoneyInput(productDraft.price)!)}</b>
              {!productDraft.disponivel && <em>Pausado</em>}
            </div>
          </div>
        </div>
        {suspended.length > 0 && <div className={styles.ad04Blocked} role="status"><p>Este combo não é vendido {pausedReason({ pausedComponents: suspended })}. Salve ou feche e reative o item na lista de produtos.</p></div>}
        {/* DFL-R88-CATALOG-CHECK: apenas conferência local; API mantém validações. */}
        {!(Boolean(productDraft.name.trim()) && Boolean(productDraft.description.trim()) && Boolean(productDraft.image.trim()) && parseMoneyInput(productDraft.price) !== null && (parseMoneyInput(productDraft.price) ?? -1) >= 0) && <section className={styles.r88Readiness} aria-label="Conferência antes de salvar">
          <div className={styles.r88ReadinessHead}><strong>Conferência do cadastro</strong><span>{[
            Boolean(productDraft.name.trim()), Boolean(productDraft.description.trim()),
            Boolean(productDraft.image.trim()),
            parseMoneyInput(productDraft.price) !== null && (parseMoneyInput(productDraft.price) ?? -1) >= 0,
          ].filter(Boolean).length}/4 essenciais</span></div>
          <div className={styles.r88ReadinessItems}>
            {([
              ["Nome", Boolean(productDraft.name.trim()), "essencial"],
              ["Descrição", Boolean(productDraft.description.trim()), "essencial"],
              ["Foto", Boolean(productDraft.image.trim()), "essencial"],
              ["Preço", parseMoneyInput(productDraft.price) !== null && (parseMoneyInput(productDraft.price) ?? -1) >= 0, "venda"],
            ] as Array<[string, boolean, ProductEditorStep]>).map(([label, done, step]) => (
              <button type="button" key={label} data-ready={done} onClick={() => { haptic("step"); setProductStep(step); }}
                aria-label={`${label}: ${done ? "preenchido" : "pendente"}. Ir para etapa ${step}`}>
                <span aria-hidden="true">{done ? <Check size={14}/> : <Circle size={14}/>}</span>{label}
              </button>
            ))}
          </div>
          <small>Confira também as opções e a composição. O sistema confere tudo antes de salvar.</small>
        </section>}
        <div className={styles.editorIntro} data-editor-step="essencial"><details className={styles.r292Guide}><summary>Ingredientes ou produtos no combo?</summary><p>Preencha o essencial primeiro. Ingredientes descrevem o lanche; componentes vinculados são os produtos entregues no combo.</p></details></div>
        {productMode === "edit" && advancedProduct && <div className={styles.idBox} data-editor-step="opcoes"><span>Código permanente do produto</span><strong>{productDraft.id}</strong></div>}
        {recoverableDraft && <DraftOffer onRecover={recoverDraft} onDiscard={discardDraft} />}
        <div className={styles.form}>
          <label className={styles.full} data-editor-step="essencial">Nome<input data-field="product-name" value={productDraft.name} onChange={(e) => setProductDraft({ ...productDraft, name: e.target.value })} placeholder="Ex.: Burger Mineirin" /></label>
          <label className={styles.full} data-editor-step="essencial">Descrição curta<textarea data-field="product-description" value={productDraft.description} onChange={(e) => setProductDraft({ ...productDraft, description: e.target.value })} placeholder="Texto curto para o card" /></label>
          <div className={styles.formChoice} data-editor-step="essencial"><ChoicePicker label="Categoria" value={productDraft.category} onChange={(category) => setProductDraft({ ...productDraft, category })} options={categoryOptions} /></div>
          <div className={styles.photoUpload} data-editor-step="essencial">
              <label className={styles.photoButton} data-busy={imageUploading}>
                <input ref={productPhotoInputRef} type="file" accept="image/jpeg,image/png,image/webp" disabled={imageUploading} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void uploadProductImage(file);
                }} />
                {imageUploading ? "Enviando foto..." : productDraft.image ? "Trocar foto" : "Selecionar foto"}
              </label>
              <div><strong>Foto do produto</strong><small>JPG, PNG ou WebP · até 5 MB. A foto é otimizada automaticamente.</small></div>
            </div>
          <label className={styles.full} data-editor-step="conteudo">Título dos detalhes<input value={productDraft.detailsTitle} onChange={(e) => setProductDraft({ ...productDraft, detailsTitle: e.target.value })} placeholder="Ex.: O que vem no Uai?" /></label>
          <label className={styles.full} data-editor-step="conteudo">Ingredientes / composição<textarea value={productDraft.detailsItems} onChange={(e) => setProductDraft({ ...productDraft, detailsItems: e.target.value })} placeholder={"Um item por linha\nPão\nHambúrguer\nBacon"} /></label>
          {!productDraft.detailsItems.trim() && !productDraft.bundleItems.length && ingredientsFromDescription(productDraft.description).length > 0 && <button type="button" className={`${styles.full} ${styles.fromDescription}`} data-editor-step="conteudo" onClick={() => setProductDraft({ ...productDraft, detailsItems: ingredientsFromDescription(productDraft.description).join("\n"), ingredientsComplete: false })}>Começar pela descrição: {ingredientsFromDescription(productDraft.description).join(", ")}<small>Confira e complete antes de salvar.</small></button>}
          <div className={styles.full} data-editor-step="conteudo"><CatalogRemovalOptions detailsItems={productDraft.detailsItems} category={productDraft.category} hasBundle={productDraft.bundleItems.length>0} value={productDraft.removableIngredients} complete={productDraft.ingredientsComplete} noRemovals={productDraft.noRemovalsAllowed} onChange={(removableIngredients,noRemovalsAllowed)=>setProductDraft({...productDraft,removableIngredients,noRemovalsAllowed:removableIngredients.length?false:(noRemovalsAllowed??productDraft.noRemovalsAllowed)})} onCompleteChange={ingredientsComplete=>setProductDraft({...productDraft,ingredientsComplete})}/></div>
          <label className={styles.full} data-editor-step="conteudo">Acompanha<textarea value={productDraft.includedExtras} onChange={(e) => setProductDraft({ ...productDraft, includedExtras: e.target.value })} placeholder="Maionese temperada da casa, molho verde e ketchup sachê" /></label>
          {advancedProduct && <div className={`${styles.full} ${styles.commercialBlock}`} data-editor-step="opcoes">
            <div className={styles.commercialHead}><div><strong>Página para divulgação</strong><small>Link público para Google, Instagram e WhatsApp</small></div></div>
            <div className={styles.priceFields}>
              <label>Seção da URL<input value={productDraft.publicSection} onChange={(e) => setProductDraft({ ...productDraft, publicSection: slugify(e.target.value) })} placeholder={productDraft.showInOffers ? "ofertas-da-familia" : "lanches"} /></label>
              <label>Nome na URL<input value={productDraft.publicSlug} onChange={(e) => setProductDraft({ ...productDraft, publicSlug: slugify(e.target.value) })} placeholder={slugify(productDraft.name) || "nome-do-produto"} /></label>
            </div>
            <p className={styles.promoHint}>dafamilialanches.com.br/{productDraft.publicSection || (productDraft.showInOffers ? "ofertas-da-familia" : productDraft.category)}/{productDraft.publicSlug || slugify(productDraft.name) || "produto"}</p>
          </div>}
          <div className={styles.full} data-editor-step="conteudo">
            <ComboComponentsEditor selfId={productDraft.id} name={productDraft.name} description={productDraft.description} ingredients={productDraft.detailsItems} items={productDraft.bundleItems} products={products} categories={categories} onChange={(bundleItems)=>setProductDraft({...productDraft,bundleItems})} />
          </div>
          {advancedProduct && <div className={`${styles.full} ${styles.commercialBlock}`} data-editor-step="opcoes">
            <div className={styles.commercialHead}><div><strong>Oferta junto com o produto</strong><small>Sugerida ao cliente, com preço definido pela loja</small></div></div>
            <div className={styles.priceFields}>
              <div className={styles.r292ChoiceField}><ChoicePicker label="Produto adicional" value={productDraft.upsellProductId} onChange={(upsellProductId)=>setProductDraft({...productDraft,upsellProductId,upsellUnitPrice:upsellProductId===productDraft.upsellProductId?productDraft.upsellUnitPrice:""})} options={[
                {value:"",label:"Sem oferta"},...products.filter(candidate=>candidate.id!==productDraft.id&&candidate.disponivel!==false).map(candidate=>({value:candidate.id,label:`${candidate.name} · ${money(candidate.price)}`}))
              ]}/></div>
              <label>Preço especial<div className={styles.moneyInput}><span>R$</span><input data-bare inputMode="decimal" disabled={!productDraft.upsellProductId} value={productDraft.upsellUnitPrice} aria-label="Preço especial do upsell" onChange={(e)=>setProductDraft({...productDraft,upsellUnitPrice:moneyTyping(e.target.value)})} onBlur={(e)=>setProductDraft({...productDraft,upsellUnitPrice:moneyDraft(e.target.value)})} placeholder="0,00" /></div></label>
            </div><p className={styles.promoHint}>O preço especial nunca é calculado dividindo o combo e é conferido de novo ao fechar o pedido.</p>
          </div>}
          <section className={`${styles.full} ${styles.saleSection}`} data-editor-step="venda" aria-label="Preço">
            <h4>Preço de venda</h4>
            <div className={styles.priceFields}>
              <label>Atual<div className={styles.moneyInput}><span>R$</span><input data-bare inputMode="decimal" data-field="product-price" value={productDraft.price} onChange={(e) => setProductDraft({ ...productDraft, price: moneyTyping(e.target.value) })} onBlur={(e) => setProductDraft({ ...productDraft, price: moneyDraft(e.target.value) })} placeholder="0,00" /></div></label>
              <label>Anterior<div className={styles.moneyInput}><span>R$</span><input data-bare inputMode="decimal" value={productDraft.oldPrice} onChange={(e) => setProductDraft({ ...productDraft, oldPrice: moneyTyping(e.target.value) })} onBlur={(e) => setProductDraft({ ...productDraft, oldPrice: moneyDraft(e.target.value) })} placeholder="0,00" /></div></label>
            </div>
            {(() => { const promo=promoMetrics(productDraft.price,productDraft.oldPrice); return promo ? <div className={styles.saving} role="group" aria-label="Como aparecerá no cardápio"><small>Como aparecerá no cardápio</small><s>{money(promo.oldPrice)}</s><strong>{money(promo.price)}</strong><em>-{promo.percent}%</em></div> : <p className={styles.promoHint}>Preço anterior é opcional: maior que o atual, mostra a oferta no cardápio.</p>; })()}
          </section>

            {advancedProduct && <label className={styles.full} data-editor-step="opcoes">Endereço da foto (avançado)<input data-field="product-image" value={productDraft.image} onChange={(e) => setProductDraft({ ...productDraft, image: e.target.value, thumbImage: "" })} placeholder="/img/produto.png ou URL https://..." /><small>Normalmente você não precisa mexer aqui: use “Trocar foto” lá em cima. O endereço é preenchido sozinho.</small></label>}
        </div>
        {productDraft.image.trim() && <div className={styles.photoReady} data-editor-step="essencial" role="status"><Check size={14} aria-hidden="true"/> Foto selecionada. Confira a prévia acima.</div>}
          <div className={styles.full} data-editor-step="venda"><OfferConference check={checkOffer({ name: productDraft.name, detailsItems: productDraft.detailsItems.split("\n").map((x) => x.trim()).filter(Boolean), id: productMode === "edit" ? productDraft.id : "", price: parseMoneyInput(productDraft.price), oldPrice: productDraft.oldPrice.trim() ? parseMoneyInput(productDraft.oldPrice) : null, disponivel: productDraft.disponivel, bundleItems: productDraft.bundleItems }, products)} previousPrice={parseMoneyInput(productDraft.oldPrice) || undefined} reason={productDraft.offerReason} onReason={(offerReason) => setProductDraft({ ...productDraft, offerReason })} /></div>
        <section className={styles.saleSection} data-editor-step="venda" aria-label="Disponibilidade">
          <AdminSwitch label="Disponível" detail={productDraft.disponivel ? "À venda no cardápio" : "Produto pausado"} checked={productDraft.disponivel} onChange={(disponivel) => setProductDraft({ ...productDraft, disponivel })} />
          {productMode === "edit" && !productDraft.disponivel && <div className={styles.pauseFields}>
            <label><span>Motivo da pausa <small>· só você vê</small></span><input maxLength={140} value={productDraft.pauseReason ?? ""} onChange={(e) => setProductDraft({ ...productDraft, pauseReason: e.target.value })} placeholder="Ex.: acabou o pão" /></label>
            <div><span>Previsão de volta <small>· opcional</small></span><AdminDateField label="Previsão de volta" value={productDraft.pauseReturn ?? ""} onChange={(pauseReturn) => setProductDraft({ ...productDraft, pauseReturn })} /></div>
          </div>}
        </section>
        <section className={styles.saleSection} data-editor-step="venda" aria-label="Exibição no cardápio">
          <h4>Exibição no cardápio</h4>
          <AdminSwitch icon={<Star size={20} />} label="Sugestão da casa" detail="Destacar como recomendação" checked={productDraft.isSuggestion} onChange={(isSuggestion) => setProductDraft({ ...productDraft, isSuggestion })} />
          <AdminSwitch icon={<LayoutGrid size={20} />} label="Ofertas da Família" detail="Exibir na vitrine de ofertas" checked={productDraft.showInOffers} onChange={(showInOffers) => setProductDraft({ ...productDraft, showInOffers })} />
        </section>
        {productDraft.category !== "bebidas" && <div className={styles.addonPicker} data-editor-step="venda">
          <button type="button" className={styles.addonRow} aria-expanded={showAddonChoices} onClick={() => setShowAddonChoices(value => !value)}><SlidersHorizontal size={20} aria-hidden="true"/><span><b>Adicionais permitidos</b><small>{productDraft.addonIds === undefined ? "Todos os adicionais ativos" : `${productDraft.addonIds.length} selecionados`}</small></span><ChevronDown size={18} aria-hidden="true"/></button>
          {showAddonChoices && <><button type="button" className={styles.addonDisclosure} disabled={productDraft.addonIds === undefined} onClick={() => setProductDraft({ ...productDraft, addonIds: undefined })}>Permitir todos</button>
           <div className={styles.addonLimitsV86}>
             <div className={styles.addonPolicyInfo}><strong>Regras de escolha</strong><span>{addonPolicyHint({minAddonSelections:Number(productDraft.minAddonSelections),maxAddonSelections:Number(productDraft.maxAddonSelections)})}</span></div>
             <label>Mínimo de adicionais<AdminNumberField label="Mínimo de adicionais" max={20} value={productDraft.minAddonSelections} onChange={raw=>setProductDraft({...productDraft,minAddonSelections:raw})}/></label>
             <label>Máximo de adicionais<AdminNumberField label="Máximo de adicionais" max={20} value={productDraft.maxAddonSelections} onChange={raw=>setProductDraft({...productDraft,maxAddonSelections:raw})}/></label>
             <small>Sem alterar os produtos antigos: 0–20. Para exigir uma escolha, use mínimo 1. Configuração conferida novamente ao salvar.</small>
           </div>
           <AddonGroupsEditor value={productDraft.addonGroups} addons={addons} onChange={addonGroups=>setProductDraft({...productDraft,addonGroups})}/>
           {showAddonChoices && <div className={styles.checks}>{addons.map((addon) => { const checked = productDraft.addonIds === undefined || productDraft.addonIds.includes(addon.id); return <label key={addon.id}><input type="checkbox" checked={checked} onChange={() => { const base = productDraft.addonIds === undefined ? addons.map((item) => item.id) : productDraft.addonIds; setProductDraft({ ...productDraft, addonIds: checked ? base.filter((id) => id !== addon.id) : [...base, addon.id] }); }} /><span>{addon.name}</span><small>{money(addon.price)}</small></label>; })}</div>}</>}
        </div>}
        <button type="button" data-editor-step="opcoes" className={styles.advancedDisclosure} onClick={() => setAdvancedProduct(value => !value)}>{advancedProduct ? "Ocultar configurações avançadas" : "Configurações avançadas · link, oferta e caminho da foto"}</button>
        <details className={styles.r276ReviewDisclosure}>
          <summary>Revisão detalhada do cadastro <span>Expandir</span></summary>
        {/* DFL-R94-MACRO-360 — revisao comercial da configuracao local. */}
        <div className={styles.r94EditorSummary} role="status" aria-live="polite">
          <strong>Revisão antes de salvar</strong>
          <span>{productDraft.disponivel ? "Disponível" : "Pausado"} · {productDraft.showInOffers ? "Em ofertas" : "Sem destaque em ofertas"} · {productDraft.category === "bebidas" ? "Sem adicionais" : `${productDraft.addonIds === undefined ? "Todos" : productDraft.addonIds.length} adicionais permitidos`}</span>
          <span>{productDraft.bundleItems.length ? `${productDraft.bundleItems.length} componentes cadastrados no combo` : "Sem componentes de combo vinculados"}</span>
        </div>
        <div className={styles.r97Review} role="status" aria-live="polite"><strong>Revisão do cadastro</strong><span>{productDraft.disponivel ? "Será disponibilizado no cardápio" : "Permanecerá pausado"} · {productDraft.showInOffers ? "Em destaque nas ofertas" : "Sem destaque em ofertas"}</span><small>{plural(productDraft.bundleItems.length, "componente vinculado", "componentes vinculados")} · {productDraft.addonIds === undefined ? "Adicionais permitidos conforme regras atuais" : `${productDraft.addonIds.length} adicionais selecionados`}. O servidor validará tudo ao salvar.</small></div>
        </details>
        {/* DFL-R98-MACRO-FINAL: impacto da disponibilidade para produtos vinculados. */}
        {!productDraft.disponivel && products.some((item) => item.id !== productDraft.id && item.bundleItems?.some((component) => component.productId === productDraft.id)) &&
          <p className={styles.r98DependencyNotice} role="status">Atenção: este produto aparece na composição de {products.filter((item) => item.id !== productDraft.id && item.bundleItems?.some((component) => component.productId === productDraft.id)).length === 1 ? "1 combo" : `${products.filter((item) => item.id !== productDraft.id && item.bundleItems?.some((component) => component.productId === productDraft.id)).length} combos`}. Pausar pode afetar a oferta desses combos.</p>}
        </div>
        <div className={styles.editorActionsV86} data-step={productStep}>
          <button type="button" className={styles.backAction} onClick={() => { haptic("step"); if (productStep === "essencial") { void closeProductEditor(); } else setProductStep(productStep === "conteudo" ? "essencial" : productStep === "venda" ? "conteudo" : "venda"); }}>{productStep === "essencial" ? "Cancelar" : "Voltar"}</button>
          {productStep !== "opcoes" ? <button type="button" className={styles.nextAction} onClick={() => { haptic("step"); if (productStep === "venda") setAdvancedProduct(true); setProductStep(productStep === "essencial" ? "conteudo" : productStep === "conteudo" ? "venda" : "opcoes"); }}>Continuar</button> :
          <button type="button" className={styles.publishAction} onClick={() => void saveProduct()} disabled={busy.startsWith("product-") || imageUploading || saveProductBusy.current}>
            {busy.startsWith("product-") ? "Salvando..." : imageUploading ? "Aguarde a foto" : productMode === "create" ? "Criar produto" : "Salvar alterações"}
          </button>}
        </div>
      </section>
    </div>}
    </>;
}
