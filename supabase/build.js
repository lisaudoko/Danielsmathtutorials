// Puts the server into one file to paste into Supabase:  node supabase/build.js
// The file holds the paid content, so supabase/dist is never committed.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function build({ npm = true } = {}) {
  const { SUBJ, T: all } = require('../server/content');
  const T = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { name: v.name }])); // the server only needs names
  const { premiumScript } = require('../server/premium');
  const migrations = fs.readdirSync(path.join(root, 'server', 'migrations')).filter(f => f.endsWith('.sql')).sort()
    .map(f => [f, read('server/migrations/' + f)]);

  const modules = { 'server/content.js': `module.exports = ${JSON.stringify({ SUBJ, T })};`, 'config/pricing.json': `module.exports = ${read('config/pricing.json')};` };
  const outside = new Set();
  const resolve = (from, name) => {
    if (!name.startsWith('.')) { if (!['@electric-sql/pglite', 'vm'].includes(name) || !npm) outside.add(name); return name; }
    let file = path.posix.join(path.posix.dirname(from), name);
    if (!/\.(js|json)$/.test(file)) file += '.js';
    add(file);
    return file;
  };
  // Command-line blocks never run in the function.
  const rewrite = (file, code) => code.replaceAll('require.main === module', 'false').replace(/require\('([^']+)'\)/g, (m, name) => `__require(${JSON.stringify(resolve(file, name))})`);
  function add(file) {
    if (file in modules) return;
    modules[file] = '';
    modules[file] = rewrite(file, read(file));
  }
  const entry = rewrite('entry.js', read('supabase/entry.js').replace(/require\('\.\/server\//g, "require('./server/"));

  if (npm) { const { dependencies } = require('../package.json'); if (!dependencies.pg) throw new Error('pg is missing'); }
  const spec = name => {
    if (name.startsWith('node:')) return name;
    if (['crypto', 'fs', 'path', 'util', 'vm', 'zlib', 'http'].includes(name)) return 'node:' + name;
    // Tests run the file in Node, which finds the stand-in database from the project folder.
    if (!npm) return name === '@electric-sql/pglite' ? require('url').pathToFileURL(require.resolve('@electric-sql/pglite')).href : name;
    const version = require(path.join(root, 'node_modules', name, 'package.json')).version;
    return `npm:${name}@${version}`;
  };
  // Stripe and Claude are used by name in the entry.
  outside.add('stripe'); outside.add('@anthropic-ai/sdk');
  const names = [...outside];
  return [
    '// @ts-nocheck',
    '// Built by supabase/build.js. Do not edit here. Holds paid content: keep it private.',
    ...names.map((n, i) => n === '@electric-sql/pglite' ? `import * as dep${i} from '${spec(n)}';` : `import dep${i} from '${spec(n)}';`),
    "import { Buffer } from 'node:buffer';",
    "import process from 'node:process';",
    `const __outside = { ${names.map((n, i) => `${JSON.stringify(n)}: dep${i}`).join(', ')} };`,
    'const __modules = {',
    ...Object.entries(modules).map(([file, code]) => `${JSON.stringify(file)}: function (module, exports, __require, __dirname) {\n${code}\n},`),
    '};',
    'const __cache = {};',
    'function __require(name) {',
    '  if (name in __outside) return __outside[name];',
    '  if (!__modules[name]) throw new Error("Not available here: " + name);',
    '  if (!__cache[name]) { const module = __cache[name] = { exports: {} }; __modules[name](module, module.exports, __require, "/"); }',
    '  return __cache[name].exports;',
    '}',
    `const MIGRATIONS = ${JSON.stringify(migrations)};`,
    `const PREMIUM = ${JSON.stringify(premiumScript(path.join(root, 'server', 'premium', 'prem.js')))};`,
    `const Stripe = __outside['stripe'];`,
    `const Anthropic = __outside['@anthropic-ai/sdk'];`,
    entry
  ].join('\n') + '\n';
}

module.exports = { build };
if (require.main === module) {
  const out = path.join(__dirname, 'dist', 'index.ts');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, build());
  console.log(`Wrote ${out} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
}
