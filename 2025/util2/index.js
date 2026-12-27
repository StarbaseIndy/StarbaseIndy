const { createRequire } = require('module');
const path = require('path');

const requireTool = createRequire(require.resolve('../../scripts/package.json'));
process.argv.splice(2, 0,
  '--config', path.join(__dirname, 'config.json'),
  '--app-cache', path.join(__dirname, '..', 'konopas.appcache')
);
requireTool('konopas-tools/generateData.js');
