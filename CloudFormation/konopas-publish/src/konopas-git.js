'use strict';

const Octokat = require('octokat');
const { generateData, parseSheetConfig } = require('./generate-data');


async function loadPublishTarget(config) {
  const octo = new Octokat({ token: config.github.token });
  const repo = octo.repos(config.github.username, config.github.reponame);
  const subdir = config.repository.subdir.replace(/(.*[^/])[/]?$/, '$1/');
  const branch = config.repository.branch || 'heads/master';

  const main = await repo.git.refs(branch).fetch();
  const ref = main.object.sha;
  const configText = await repo.contents(`${subdir}util2/config.json`).read({ ref });
  return { repo, subdir, main, ref, sheets: parseSheetConfig(configText) };
}

async function updateKonopasFiles({ repo, subdir, main, ref, sheets }, accessToken) {
  const generated = await generateData(sheets, accessToken);
  const { content } = generated.find(file => file.name === 'program.js');
  const program = JSON.parse(content.slice('var program = '.length, -1));
  const { getScheduleReport } = require('konopas-tools/scheduleConflicts.js');
  const scheduleReport = getScheduleReport(program);
  const files = generated.map(({ name, content }) => ({ path: `${subdir}data/${name}`, content }));
  const { items: yearEntries } = await repo.contents(subdir.replace(/\/$/, '')).fetch({ ref });
  const existing = new Set(yearEntries.map(entry => entry.path));
  const dataDir = yearEntries.find(entry => entry.name === 'data' && entry.type === 'dir');
  const settingsPath = `${subdir}util2/pocketSchedule.json`;
  const [dataEntries, utilEntries] = await Promise.all([
    dataDir ? repo.contents(dataDir.path).fetch({ ref }).then(result => result.items) : [],
    repo.contents(`${subdir}util2`).fetch({ ref }).then(result => result.items)
  ]);
  for (const entry of dataEntries) existing.add(entry.path);
  const { parsePocketScheduleSettings, renderPocketSchedule } = require('konopas-tools/pocketSchedule.js');
  const settings = utilEntries.some(entry => entry.path === settingsPath && entry.type === 'file')
    ? parsePocketScheduleSettings(await repo.contents(settingsPath).read({ ref }))
    : {};
  files.push({ path: `${subdir}pocketSchedule.html`, content: renderPocketSchedule(program, settings).html });
  const current = await Promise.all(files.map(file => existing.has(file.path)
    ? repo.contents(file.path).read({ ref })
    : null));
  if (files.every((file, index) => file.content === current[index])) {
    return { changed: false, scheduleReport };
  }

  const manifestPath = `${subdir}konopas.appcache`;
  const manifest = await repo.contents(manifestPath).read({ ref });
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  files.push({ path: manifestPath, content: manifest.replace(/^#.*$/m, `# ${now}`) });

  const baseCommit = await repo.git.commits(ref).fetch();
  const tree = await repo.git.trees.create({
    base_tree: baseCommit.tree.sha,
    tree: files.map(entry => ({
      path: entry.path,
      content: entry.content,
      mode: '100644',
      type: 'blob',
    })),
  });

  const commit = await repo.git.commits.create({
    message: 'Scripted publish.',
    tree: tree.sha,
    parents: [ref],
  });

  await main.update({ sha: commit.sha });
  console.log('Done!');
  return { changed: true, scheduleReport };
}

module.exports = {
  loadPublishTarget,
  updateKonopasFiles,
}
