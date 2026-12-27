const fs = require('fs');
const path = require('path');

const repo = path.resolve(__dirname, '..');
const templates = path.join(__dirname, 'templates', 'year');
const konopasAssets = '../assets/konopas/0.9.9';
const branding = '../assets/branding/default';

function createYear(args) {
  const [year, key, programGid = '0', peopleGid = '958660582'] = args;
  if (args.length < 2 || args.length > 4 || !/^[1-9]\d{3}$/.test(year) ||
      !/^[A-Za-z0-9_-]+$/.test(key) ||
      ![programGid, peopleGid].every(gid => /^\d+$/.test(gid) && Number.isSafeInteger(Number(gid)))) {
    throw new Error('Usage: node scripts/create-year.js YYYY SPREADSHEET_ID [PROGRAM_GID [PEOPLE_GID]]');
  }

  const yearDir = path.join(repo, year);
  if (fs.existsSync(yearDir)) {
    throw new Error(`The ${year} folder already exists; refusing to overwrite it.`);
  }

  const values = {
    YEAR: year,
    KONOPAS_ASSETS: konopasAssets,
    BRANDING: branding,
    UPDATED: new Date().toISOString().slice(0, 19).replace('T', ' ')
  };
  const outputs = new Map();
  for (const file of ['README.md', 'index.html', 'publish.html', 'konopas.appcache']) {
    const template = fs.readFileSync(path.join(templates, `${file}.tpl`), 'utf8');
    outputs.set(file, template.replace(/\{\{([A-Z_]+)\}\}/g, (_, name) => {
      if (!Object.prototype.hasOwnProperty.call(values, name)) {
        throw new Error(`Unknown template field ${name} in ${file}`);
      }
      return values[name];
    }));
  }

  const config = [['program', programGid], ['people', peopleGid]].map(([name, gid]) => ({
    key, gid: Number(gid), path: '../data', name
  }));
  outputs.set(path.join('util2', 'config.json'), `${JSON.stringify(config, null, 2)}\n`);
  for (const [name, script] of [['index', 'generateData'], ['pocketSchedule', 'pocketSchedule'],
    ['parseVendorsForProgramGuide', 'parseVendorsForProgramGuide']]) {
    outputs.set(path.join('util2', `${name}.js`), `require('../../scripts/${script}');\n`);
  }
  outputs.set(path.join('util2', 'genPocketSchedule.sh'),
    '#!/usr/bin/env bash\nnode "$(dirname "$0")/pocketSchedule.js" "$@"\n');
  for (const { name } of config) {
    outputs.set(path.join('data', `${name}.js`), `var ${name} = [];\n`);
  }

  fs.mkdirSync(yearDir);
  for (const dir of ['data', 'util2']) {
    fs.mkdirSync(path.join(yearDir, dir));
  }
  for (const [file, content] of outputs) {
    fs.writeFileSync(path.join(yearDir, file), content, { flag: 'wx' });
  }
  console.log(`Created ${year}/. Review the event details in index.html and generate the guide data before publishing.`);
}

try {
  createYear(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
