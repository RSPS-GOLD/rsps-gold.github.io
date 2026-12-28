// Only the first, global block applies to every HTML response. Path-specific
// cache and preview rules are handled separately by Cloudflare.
export function globalHeaders(source) {
  const [scope, ...lines] = source.trim().split(/\r?\n/);
  if (scope !== '/*') throw new Error('The first header block must apply to all pages');
  const headers = {};
  for (const line of lines) {
    if (!/^\s/.test(line)) break;
    const pair = line.match(/^\s+([\w-]+):\s*(.+)$/);
    if (!pair) throw new Error('Invalid global header');
    headers[pair[1].toLowerCase()] = pair[2].trim();
  }
  return headers;
}
