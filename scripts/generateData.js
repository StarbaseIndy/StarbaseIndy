const path = require('path');
const getYearContext = require('./yearContext');

const { utilDir, yearDir } = getYearContext();
process.argv.splice(2, 0,
  '--config', path.join(utilDir, 'config.json'),
  '--app-cache', path.join(yearDir, 'konopas.appcache')
);
const { runCli } = require('konopas-tools/generateData.js');
runCli();
