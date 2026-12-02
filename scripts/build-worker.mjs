import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';

const output = new URL('../dist/server/', import.meta.url);
const storefront = new URL('../dist/', import.meta.url);
const worker = new URL('../worker/', import.meta.url);
const types = new Map([
  ['html', 'text/html; charset=utf-8'], ['css', 'text/css; charset=utf-8'],
  ['js', 'text/javascript; charset=utf-8'], ['json', 'application/json; charset=utf-8'],
  ['svg', 'image/svg+xml'], ['webp', 'image/webp']
]);

async function asset(file, contents = null) {
  const bytes = contents === null ? await readFile(new URL(file, storefront)) : Buffer.from(contents);
  return {
    type: types.get(file.split('.').at(-1)),
    etag: '"' + createHash('sha256').update(bytes).digest('base64url') + '"',
    data: bytes.toString('base64')
  };
}

const shop = await readFile(new URL('index.html', storefront), 'utf8');
const hostedShop = shop.replace('data-store-api=""', 'data-store-api="/api/shop" data-store-accounts');
const login = await readFile(new URL('account.html', worker), 'utf8');
const assets = {
  '/': await asset('index.html', hostedShop),
  '/login': await asset('account.html', login.replaceAll('{{mode}}', 'login').replaceAll('{{title}}', 'Log in')),
  '/signup': await asset('account.html', login.replaceAll('{{mode}}', 'signup').replaceAll('{{title}}', 'Create an account'))
};
for (const file of (await readdir(new URL('assets/', storefront))).sort()) {
  const path = 'assets/' + file;
  assets['/' + path] = await asset(path);
}

await mkdir(output, { recursive: true });
await mkdir(new URL('.openai/', storefront), { recursive: true });
await cp(new URL('../.openai/hosting.json', import.meta.url), new URL('.openai/hosting.json', storefront));
await cp(new URL('index.js', worker), new URL('index.js', output));
await writeFile(new URL('assets.js', output), 'export default ' + JSON.stringify(assets) + ';\n');
await writeFile(new URL('wrangler.json', output), JSON.stringify({
  main: 'index.js',
  compatibility_date: '2026-08-04',
  compatibility_flags: ['nodejs_compat']
}, null, 2) + '\n');
