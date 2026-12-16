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
