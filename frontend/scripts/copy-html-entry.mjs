import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = resolve(root, '../nobatgy/public/frontend/index.html')
const dest = resolve(root, '../nobatgy/www/frontend.html')
const bust = String(Date.now())

let html = readFileSync(src, 'utf8')
html = html.replace(
	/(assets\/index-[^"'?]+\.(?:js|css))(?:\?[^"']*)?/g,
	`$1?v=${bust}`
)
writeFileSync(src, html)
writeFileSync(dest, html)
console.log(`frontend.html assets cache-busted ?v=${bust}`)
