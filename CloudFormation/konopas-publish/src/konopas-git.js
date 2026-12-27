'use strict';

const Octokat = require('octokat');
const { processGoogleSheets } = require('./gsheet');


async function updateKonopasFiles(config) {
  const octo = new Octokat({ token: config.github.token });
  const repo = octo.repos(config.github.username, config.github.reponame);
  const subdir = config.repository.subdir.replace(/(.*[^/])[/]?$/, '$1/');
  const branch = config.repository.branch || 'heads/master';

  const files = [
    {
      path: `${subdir}data/people.js`,
      key: config.gdrive.people.key,
      gid: config.gdrive.people.gid,
      jsvar: 'people', // used by konopas
      content: '',
    },
    {
      path: `${subdir}data/program.js`,
      key: config.gdrive.program.key,
      gid: config.gdrive.program.gid,
      jsvar: 'program', // used by konopas
      content: '',
    },
  ];

  // Populate files structure with file contents from google sheets
  // TODO: rewrite this routine to use the Google APIs instead of using the CSV URL
  await processGoogleSheets(files);

  const main = await repo.git.refs(branch).fetch();
  const ref = main.object.sha;
  const { items: yearEntries } = await repo.contents(subdir.replace(/\/$/, '')).fetch({ ref });
  const dataDir = yearEntries.find(entry => entry.name === 'data' && entry.type === 'dir');
  const dataEntries = dataDir ? (await repo.contents(dataDir.path).fetch({ ref })).items : [];
  const current = await Promise.all(files.map(file => dataEntries.some(entry => entry.path === file.path)
    ? repo.contents(file.path).read({ ref })
    : null));
  if (files.every((file, index) => file.content === current[index])) {
    return false;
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
  return true;
}

module.exports = {
  updateKonopasFiles,
}
