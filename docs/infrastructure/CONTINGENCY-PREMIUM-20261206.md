# DFL contingency premium — independent package
06/12/2026 BRT. Existing Worker and DNS remain untouched.
- Separate from legacy static fallback: no modifications to checkout, Pix, bot, messaging, or current Vercel application.
- Builder uses public catalogue and sitemap; exact existing media manifest, source image SHA-256/size, official PWA icon. Images are optimized and embedded; no network calls or scripts on page load.
- A successful laboratory run uploads index.html, _headers, robots.txt, a root-level ZIP and evidence. Use the existing dfl-contingencia Worker; do not create a second Worker or modify the existing DNS route.
- The root ZIP is for asset upload; index.html alone remains usable if the dashboard only accepts an individual file. Only a deployment including _headers establishes the HTTP header policy. Check actual HTTPS responses and retain rollback version.
- Once merged, daily workflow builds a fresh reviewed-scope package; it does not deploy, write to Cloudflare or create orders. Unknown images, sitemap mismatch, stale catalog or verification failures block output. Live automatic publication is NOT enabled.
- Official links: https://developers.cloudflare.com/workers/static-assets/headers/ and https://developers.cloudflare.com/workers/static-assets/.
- Operator physical tests, customer push, commercial mail/rewards, outage drill and isolated Auth/Storage restoration remain separate gates. No fake orders or broadcasts in CI.
