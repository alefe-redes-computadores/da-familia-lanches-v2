# DFL security lock remediation — 06/12/2026

The read-only registry audit (47678764395) reported 3 critical, 5 high and 8 moderate package findings. Candidate 16.5.0 Next.js and matching eslint-config-next were resolved by npm with lifecycle scripts disabled and without repository write credentials. The automatic suggestion to downgrade Firebase was rejected. Explicit gRPC 1.14.5 override is retained; Firebase and Firebase Admin direct dependency specifications remain unchanged. Resolution job 146193356447 reported 0 critical, 0 high and 6 moderate findings; these are not a comprehensive security certificate. Final exact-commit gates and actual deployment remain required. No forced audit fix, no production configuration changes, no Vercel deployment. Temporary lock-resolution job removed.

Registry lock SHA-256: 0eb95b9ac4203fcabdbc8fe623c1566c15b88e86c9475ccda4b79c6d95ccc85b.
