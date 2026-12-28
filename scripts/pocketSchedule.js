const path = require('path');
const fs = require('fs');
const getYearContext = require('./yearContext');

const { yearDir, utilDir } = getYearContext();
const options = process.argv.slice(2);
const defaults = [];
if (!options.some(option => /^(?:--program|-p)(?:=|$)/.test(option))) {
  defaults.push('--program', path.join(yearDir, 'data', 'program.js'));
}
if (!options.some(option => /^(?:--output|-o)(?:=|$)/.test(option))) {
  defaults.push('--output', path.join(yearDir, 'pocketSchedule.html'));
}
process.argv.splice(2, 0, ...defaults);
const settings = path.join(utilDir, 'pocketSchedule.json');
if (!options.some(option => /^--settings(?:=|$)/.test(option)) && fs.existsSync(settings)) {
  process.argv.splice(2, 0, '--settings', settings);
}
const { runPocketSchedule } = require('konopas-tools/pocketSchedule.js');
runPocketSchedule();
