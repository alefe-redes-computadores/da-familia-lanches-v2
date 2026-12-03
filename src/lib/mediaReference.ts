/** Public reference stays on the independently stored GitHub copy, even after rollback.
 * Only the dedicated DFL media branch is routed through the R2-first read adapter. */
export function resilientMediaSource(source: string): string {
  const match = /^https:\/\/raw\.githubusercontent\.com\/alefe-redes-computadores\/da-familia-lanches-v2\/dfl-media-storage-v1\/public\/img\/(catalog\/[a-z0-9-]{1,56}-[a-f0-9]{12}\.webp|campaign\/[a-z0-9][a-z0-9_-]{2,69}-(?:desktop|mobile)-[a-f0-9]{14}\.webp)$/.exec(source);
  return match ? "/api/public/media/" + match[1] : source;
}
