import { makeHandler } from "./handler.mjs";
// SHA-256 of the randomly generated 256-bit token, NOT the token itself.
// Replaced at deployment; invalid placeholder means all requests are denied.
const verifier = "__DFL_SYNC_BACKUP_TOKEN_SHA256__";
Deno.serve(makeHandler(verifier, (name: string) => Deno.env.get(name)));
