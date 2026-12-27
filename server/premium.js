// The paid content. Kept outside public/ and sent only to Premium students.
const fs = require('fs');
const vm = require('vm');
const { activePremium } = require('./wallet');

function premiumScript(file) {
  if (!file || !fs.existsSync(file)) {
    console.warn('Premium content file not found. Premium lessons are empty.');
    return { full: 'const PREM={};', teaser: 'const PREM={};' };
  }
  const full = fs.readFileSync(file, 'utf8');
  const context = {};
  vm.createContext(context);
  vm.runInContext(full + '\n;this.PREM = PREM;', context);
  // Everyone else gets only the topic headings, for the "See Premium" box.
  const teaser = Object.fromEntries(Object.entries(context.PREM).map(([k, v]) => [k, { d: [v.d[0], ''], q: [] }]));
  return { full, teaser: `const PREM=${JSON.stringify(teaser)};` };
}

function premiumHandler({ db, session, file }) {
  const script = premiumScript(file);
  return async (req, res) => {
    const who = await session(req);
    const paid = who?.student_id && await activePremium(db, who.student_id);
    res.type('application/javascript').send(paid ? script.full : script.teaser);
  };
}

module.exports = { premiumHandler };
