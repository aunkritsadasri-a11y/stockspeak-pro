import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outPath = process.argv[2] || path.join(root, 'dist', 'stockspeak-pro-standalone.html');

const [html, css, terms, quizzes, cases, postCard, zipExport, tuckBox, cloudSync, appJs] = await Promise.all([
  fs.readFile(path.join(root, 'index.html'), 'utf8'),
  fs.readFile(path.join(root, 'styles.css'), 'utf8'),
  fs.readFile(path.join(root, 'data/terms.js'), 'utf8'),
  fs.readFile(path.join(root, 'data/quizzes.js'), 'utf8'),
  fs.readFile(path.join(root, 'data/cases.js'), 'utf8'),
  fs.readFile(path.join(root, 'post-card.js'), 'utf8'),
  fs.readFile(path.join(root, 'zip-export.js'), 'utf8'),
  fs.readFile(path.join(root, 'tuck-box.js'), 'utf8'),
  fs.readFile(path.join(root, 'cloud-sync.js'), 'utf8'),
  fs.readFile(path.join(root, 'app.js'), 'utf8'),
]);

const stripExports = (s) => s.replace(/^export\s+/gm, '');
const inlineApp = appJs
  .replace(/import\s+\{[^}]+\}\s+from\s+'\.\/data\/terms\.js';?\n?/, '')
  .replace(/import\s+\{[^}]+\}\s+from\s+'\.\/data\/quizzes\.js';?\n?/, '')
  .replace(/import\s+\{[^}]+\}\s+from\s+'\.\/data\/cases\.js';?\n?/, '')
  .replace(/import\s+\{[^}]+\}\s+from\s+'\.\/post-card\.js(?:\?[^']*)?';?\n?/, '')
  .replace(/import\s+\{[^}]+\}\s+from\s+'\.\/zip-export\.js(?:\?[^']*)?';?\n?/, '')
  .replace(/import\s+\{[^}]+\}\s+from\s+'\.\/tuck-box\.js(?:\?[^']*)?';?\n?/, '')
  .replace(/import\s+\{[\s\S]*?\}\s+from\s+'\.\/cloud-sync\.js';?\n?/, '');

let bundled = html
  .replace('<link rel="icon" type="image/svg+xml" href="./favicon.svg" />', `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64' fill='none'%3E%3Crect width='64' height='64' rx='16' fill='%230F172A'/%3E%3Cpath d='M14 43L26 31L34 37L49 20' stroke='%2310B981' stroke-width='5.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M39 20H49V30' stroke='%2310B981' stroke-width='5.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E" />`)
  .replace('<link rel="manifest" href="./manifest.json" />', '')
  .replace(/<link rel="stylesheet" href="\.\/styles\.css(?:\?[^"]*)?" \/>/, `<style>\n${css}\n</style>`)
  .replace(
    /<script type="module" src="\.\/app\.js(?:\?[^"]*)?"><\/script>/,
    `<script>\n(function(){\n${stripExports(terms)}\n${stripExports(quizzes)}\n${stripExports(cases)}\n${stripExports(postCard)}\n${stripExports(zipExport)}\n${stripExports(tuckBox)}\n${stripExports(cloudSync)}\n${inlineApp}\n})();\n</script>`
  );

await fs.mkdir(path.dirname(outPath), { recursive: true });
await fs.writeFile(outPath, bundled, 'utf8');
console.log(`Bundled standalone preview to: ${outPath} (${Math.round(bundled.length / 1024)} KB)`);
