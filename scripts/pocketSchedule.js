const path = require('path');
const getYearContext = require('./yearContext');

const { yearDir } = getYearContext();
const options = process.argv.slice(2);
const defaults = [];
if (!options.some(option => /^(?:--program|-p)(?:=|$)/.test(option))) {
  defaults.push('--program', path.join(yearDir, 'data', 'program.js'));
}
if (!options.some(option => /^(?:--output|-o)(?:=|$)/.test(option))) {
  defaults.push('--output', path.join(yearDir, 'pocketSchedule.html'));
}
process.argv.splice(2, 0, ...defaults);
require('konopas-tools/pocketSchedule.js');
