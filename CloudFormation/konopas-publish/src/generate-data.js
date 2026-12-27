'use strict';

const { execFile } = require('child_process');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const { promisify } = require('util');

const run = promisify(execFile);
const generator = require.resolve('konopas-tools/generateData.js');

async function generateData(configText) {
  const config = JSON.parse(configText);
  if (!Array.isArray(config) || config.length !== 2 ||
      !['program', 'people'].every(name => config.some(item =>
        item && item.name === name && item.path === '../data' &&
        typeof item.key === 'string' && /^[\w-]+$/.test(item.key) &&
        Number.isSafeInteger(item.gid) && item.gid >= 0))) {
    throw new Error('Expected one program and one people sheet in util2/config.json, both with output path ../data.');
  }

  const workspace = await fs.mkdtemp(path.join(os.tmpdir(), 'konopas-publish-'));
  const utilDir = path.join(workspace, 'util2');
  const dataDir = path.join(workspace, 'data');
  const configFile = path.join(utilDir, 'config.json');
  return Promise.all([fs.mkdir(utilDir), fs.mkdir(dataDir)])
    .then(() => fs.writeFile(configFile, configText))
    .then(() => run(process.execPath, [generator, '--config', configFile], { timeout: 20000 }))
    .then(() => Promise.all(['people.js', 'program.js'].map(name =>
      fs.readFile(path.join(dataDir, name), 'utf8').then(content => ({ name, content })))))
    .finally(() => fs.rm(workspace, { recursive: true, force: true }));
}

module.exports = generateData;
