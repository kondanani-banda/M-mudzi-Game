// Packs the production build into one HTML file that opens straight from disk.
import { readFileSync, writeFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../dist/${p}`, import.meta.url), 'utf8');
let html = read('index.html');
let script = '';
html = html.replace(/<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/, (_, p) => {
  script = read(p).replace(/<\/script/g, '<\\/script');
  return '';
});
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/, (_, p) => `<style>${read(p)}</style>`);
if (!script) throw new Error('Could not find the bundled script in dist/index.html');
html = html.replace('</body>', () => `<script type="module">${script}</script>\n</body>`);
writeFileSync(new URL('../mmudzi-standalone.html', import.meta.url), html);
console.log(`mmudzi-standalone.html (${Math.round(html.length / 1024)} KB)`);
