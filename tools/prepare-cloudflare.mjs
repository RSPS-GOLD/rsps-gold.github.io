import { copyFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// Validate the same public file list as Pages and remove the private build manifest.
const root = new URL('../', import.meta.url)
execFileSync(process.execPath, [fileURLToPath(new URL('tools/prepare-pages.mjs', root))], { stdio: 'inherit' })
for (const name of ['.assetsignore', '_headers', '_redirects']) {
  await copyFile(new URL('cloudflare/' + name, root), new URL('dist/' + name, root))
}
