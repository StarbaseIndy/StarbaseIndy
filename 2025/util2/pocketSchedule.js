const { createRequire } = require('module');
const path = require('path');

const requireTool = createRequire(require.resolve('../../scripts/package.json'));
const options = process.argv.slice(2);
const yearDir = path.dirname(__dirname);
const defaults = [];
if (!options.some(option => /^(?:--program|-p)(?:=|$)/.test(option))) {
  defaults.push('--program', path.join(yearDir, 'data', 'program.js'));
}
if (!options.some(option => /^(?:--output|-o)(?:=|$)/.test(option))) {
  defaults.push('--output', path.join(yearDir, 'pocketSchedule.html'));
}
process.argv.splice(2, 0, ...defaults);
requireTool('konopas-tools/pocketSchedule.js');
