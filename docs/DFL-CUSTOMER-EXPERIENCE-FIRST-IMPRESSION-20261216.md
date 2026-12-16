# DFL Customer Experience & First Impression 360 GOLD
Base productive: 08f38fadcf20f203b86b5631c1cabd952ba6980d (PR34 integrated). Isolated branch. Not a terminal certification.
## Scope and evidence
- CX01 committed: toast layering, Lucide semantics, quantity delta, counter feedback. Check browser/physical visibility, multiple actions, reduced motion and undo. Global admin/noncart consolidation pending.
- CX02 committed: compact history, current catalog thumbnails by historical ID only, details collapsed except explicit target, tracking link compact. Preserve order notes, historic price and repeat confirmation. Guest/linked history parity pending.
- CX03 committed: shared Google mark, compact drawer and sticky header. Authentication unchanged. Verify branding and keyboard on mobile/desktop.
- CX04 committed: shorter checkout preferences, prominent confirmation, explicit WhatsApp consent preserved; verified email default remains true and opt-out preserved. Delivery push currently restricted in backend, capability, UI and worker. Extension pending: separate mode-specific consent/event identity, dispatch only on verified transition, no duplicate or uncertain retry, independent flag OFF until certified; no activation or message sent.
- CX05 committed: smaller Assist panel, compound positive query, spelled people count and linked-component exclusions. No external AI or paid API. Pending: unify commercial and help intent into one input, contextual questions, composition and availability edge cases, test recommendations and support routing.
- CX06 committed: commercial labels, real savings beside price, no competing badges. Pending: order dispatch/printing and admin visual audit, no hardware or integration changes without evidence.
- CX07: APK loyalty exception reported by owner. Local error boundary committed, root cause not reproduced or certified. Capture installed version, sanitized error and reproduce with synthetic auth/cache/permission scenarios. Do not mark fixed from containment alone.
- CX08: audit first visit, Home/search/cards/product/cart/checkout/success/orders/account/fidelity/Assist/drawer/admin; empty/loading/offline and long content at 320/360/390/412/768/1024. Compare DFL Entregas and Finance shared style without copying unsuitable layout. Audit print labels/dispatch before altering.
- CX09: measure LCP/INP/CLS, public static cache HIT/MISS, R2 asset sizes and fallback; do not cache authenticated data, checkout, orders, private tracking or change DNS/credentials/costs. No performance claims before measurements.
## Reference principles
- Baymard: https://baymard.com/research-articles/product-page-price-discounts — actual discount and amount saved next to price.
- Google identity branding: https://developers.google.com/identity/branding-guidelines — logo proportions, button readability.
- web.dev: https://web.dev/articles/vitals — LCP <=2.5s, INP <=200ms, CLS <=0.1 at p75 in field.
- Cloudflare: https://developers.cloudflare.com/cache/concepts/cache-control/ — respect private/no-store.
## Gates
Exact-head Sales/R85, negative tests, visual/behavioral evidence, physical homologation. No production writes, customer messages, unilateral A11 activation or merge until approved. Zero false green. Legacy tests tied to implementation must be updated only with equivalent or stronger behavioral protection.

## Cognitive experience contracts — execution delta
References consulted: NN/g https://www.nngroup.com/articles/ten-usability-heuristics/ and https://www.nngroup.com/articles/aesthetic-minimalist-design/ ; Baymard https://baymard.com/research-articles/product-page-price-discounts ; W3C https://www.w3.org/TR/WCAG22/ . These are usability principles, not promises about subconscious behavior or sales uplift.
- COG01 ordinary Assist opening goes directly to task; guide remains optional. Pure test distinguishes explicit guide from normal opening.
- COG02 unified input distinguishes explicit support from food discovery; order uncertainty routes to My Orders, not a new purchase. Negative tests preserve commercial discount queries and dietary exclusions.
- COG03 price and real savings adjacent; history details on demand; touch feedback and semantic colors remain grounded in actual state. Browser proof of all new surfaces remains outstanding.
- COG04 fidelity displays confirmed benefits separately from uncertain cached data, prevents selecting unconfirmed benefits and offers retry. Original APK exception still needs actual stack/version reproduction.
- COG05 thermal receipt prioritizes order reference, fulfillment, quantities and notes, preserving both paper profiles and manual print action. Hardware output still unverified.
- CX04 delivery push implementation: distinct dispatch event, owner and consent validation, independent server/client switches OFF, legacy pickup records preserved, no provider calls outside synthetic tests. One dispatch notice per consent; not a general multi-stage push rollout. Browser fixture tests both feature states with explicit build-time flags.
- CI checkpoint 1a58ed21b6175cf5656f6743981bba2f42f639cd: Sales 49823593326 and R85 49823593461 success. Push checkpoint 657433984a05931715198bb9b2a41ce6bbc1ab21: Sales 49824027500 passed, R85 49824027439 failed at browser delivery-off state; next-build and phone-and-types passed. Corrected hermetic browser flag definition and extended both states; new HEAD requires CI. No production change.

## CX print — owner correction and extension
Owner confirmed nominal 58 mm, not 78 mm. Keep 48 mm useful profile and optional 80 mm/68 mm profile; explicit selection remembered locally only, no automatic hardware configuration. Admin > Loja e horários > Impressão provides local example, marked TESTE, no database/order/finance/messages/queue. Three manual views: full, kitchen, courier; courier only explicit delivery and nonblocked status. Canonical payment authority reused, unconfirmed receipt never presented as debt or settled. No automatic jobs changed. Browser lab exercises 6 real HTML/CSS previews and explicit print only; physical driver and paper test remain required. Placement reuses existing store tools, no new tab.

Print regression checks actual sample action, restored/invalid/blocked storage, and captures both UI and actual print media for every view. Printing tools have an isolated Admin boundary so a store-settings rendering failure does not remove the local printer test.

## ONE DESIGN — native action contract and Gestor migration
Shared DflButton component implements semantic primary, secondary, success, route, danger and icon roles with native keyboard/disabled behavior, 44px target and reduced motion. Applied to Gestor stage actions, printing, cancellation, logistics link, admin confirmation, modal close, cart toast and repeat purchase. Scoped CSS supersedes legacy last-child danger and hidden rush logistics rules. Queue exposes actual first item note and print directly; full detail remains accessible. Browser fixture tests real action attributes, touch geometry and print callback independent of status mutation. No change to order state machine or automatic print. Prior HEAD 1e3102c6 Sales PASS, R85 browser/build/typecheck PASS, whitespace check FAIL in this document; whitespace removed. Exact new HEAD needs CI. Remaining component inventory and toast unification not claimed complete.
