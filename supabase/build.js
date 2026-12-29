// node supabase/build.js
// Writes dist/index.ts (paste into Supabase) and dist/pep/ (upload to Hostinger).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function bundle({ npm = true } = {}) {
  const names = require('../jobs.js').loadNames();
  const modules = {}, outside = new Set();
  const resolve = (from, name) => {
    if (!name.startsWith('.')) { if (!['@electric-sql/pglite', 'vm'].includes(name) || (!npm && name !== 'vm')) outside.add(name); return name; }
    let file = path.posix.join(path.posix.dirname(from), name);
    if (!file.endsWith('.js')) file += '.js';
    add(file);
    return file;
  };
  // Command-line blocks never run in the function.
  const rewrite = (file, code) => code.replaceAll('require.main===module', 'false')
    .replace(/require\('([^']+)'\)/g, (m, name) => `__require(${JSON.stringify(resolve(file, name))})`);
  function add(file) {
    if (file in modules) return;
    modules[file] = '';
    modules[file] = rewrite(file, read(file));
  }
  const entry = rewrite('entry.js', read('supabase/entry.js'));
  const spec = name => {
    if (name.startsWith('node:')) return name;
    if (['fs', 'path', 'util', 'crypto', 'http'].includes(name)) return 'node:' + name;
    if (!npm) return name === '@electric-sql/pglite' ? require('url').pathToFileURL(require.resolve(name)).href : name;
    return `npm:${name}@${require(path.join(root, 'node_modules', name, 'package.json')).version}`;
  };
  const outer = [...outside];
  return [
    '// @ts-nocheck',
    '// Built by supabase/build.js. Do not edit here.',
    ...outer.map((n, i) => n === '@electric-sql/pglite' ? `import * as dep${i} from '${spec(n)}';` : `import dep${i} from '${spec(n)}';`),
    "import { Buffer } from 'node:buffer';",
    "import process from 'node:process';",
    `const __outside = { ${outer.map((n, i) => `${JSON.stringify(n)}: dep${i}`).join(', ')} };`,
    'const __modules = {',
    ...Object.entries(modules).map(([file, code]) => `${JSON.stringify(file)}: function (module, exports, __require, __dirname) {\n${code}\n},`),
    '};',
    'const __cache = {};',
    'function __require(name) {',
    '  if (name in __outside) return __outside[name];',
    '  if (!__modules[name]) throw new Error("Not available here: " + name);',
    '  if (!__cache[name]) { const module = __cache[name] = { exports: {} }; __modules[name].call(module.exports, module, module.exports, __require, "/"); }',
    '  return __cache[name].exports;',
    '}',
    `const NAMES = ${JSON.stringify(names)};`,
    entry
  ].join('\n') + '\n';
}

// The pages, as Hostinger serves them. relayKey is only in the built folder, never in GitHub.
function website(out, relayKey) {
  fs.mkdirSync(out, { recursive: true });
  const files = fs.readdirSync(path.join(root, 'public')).filter(f => f !== 'sw.js' && fs.statSync(path.join(root, 'public', f)).isFile());
  for (const f of files) fs.copyFileSync(path.join(root, 'public', f), path.join(out, f));
  // A way back to the main website, which only this hosted copy has.
  const page = path.join(out, 'index.html');
  const back = `<a href="/" style="display:flex;align-items:center;min-height:44px;padding:0 16px;font-weight:600;color:inherit">&larr; Daniel&rsquo;s Math Tutorials</a>`;
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace('<body>', '<body>' + back));
  fs.writeFileSync(path.join(out, 'config.js'), "window.DT={mode:'live'};\n");
  // The offline copy is replaced whenever any page file changes.
  const version = crypto.createHash('sha256');
  for (const f of files) version.update(f).update(fs.readFileSync(path.join(out, f)));
  const offline = ['./', ...files.filter(f => f !== 'index.html' && !f.endsWith('.txt'))];
  fs.writeFileSync(path.join(out, 'sw.js'), `const VERSION='${version.digest('hex').slice(0, 12)}',FILES=${JSON.stringify(offline)};\n` + read('public/sw.js'));
  for (const f of ['relay.php', '.htaccess']) fs.copyFileSync(path.join(root, 'hosting', f), path.join(out, f));
  fs.writeFileSync(path.join(out, 'relay-key.php'), `<?php return '${relayKey}';\n`);
}

module.exports = { bundle, website };
if (require.main === module) {
  fs.mkdirSync(dist, { recursive: true });
  // The same keys every time, so a new build still matches the secrets already saved.
  const keyFile = path.join(dist, 'keys.json');
  if (!fs.existsSync(keyFile)) {
    const r = () => crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, JSON.stringify({ relay: r(), cron: r(), database: crypto.randomBytes(24).toString('hex') }));
  }
  fs.writeFileSync(path.join(dist, 'index.ts'), bundle());
  website(path.join(dist, 'pep'), JSON.parse(fs.readFileSync(keyFile)).relay);
  console.log('Wrote dist/index.ts and dist/pep');
}
