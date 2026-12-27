// Reads subject and topic names from the app's own content files, so there is one copy.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILES = ['maths', 'bank', 'bank2', 'bank3', 'bank4', 'maths2', 'cape1', 'cape2', 'cape3'];
const context = { Math, console };
vm.createContext(context);
vm.runInContext(FILES.map(f => fs.readFileSync(path.join(__dirname, '..', 'public', f + '.js'), 'utf8')).join('\n')
  + '\n;this.SUBJ = SUBJ; this.T = T;', context);

module.exports = { SUBJ: context.SUBJ, T: context.T };
