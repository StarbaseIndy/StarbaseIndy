import { Octokit } from '@octokit/core';
import { parsePocketScheduleSettings, renderPocketSchedule } from 'konopas-tools/pocketSchedule.js';
import { getScheduleReport } from 'konopas-tools/scheduleConflicts.js';
import { generateData, parseSheetConfig } from './generate-data.js';

function openRepository({ token, username: owner, reponame: repo }) {
  const octokit = new Octokit({ auth: token });
  const request = async (route, parameters) => (await octokit.request(route, { owner, repo, ...parameters })).data;
  const contents = (path, ref, options) =>
    request('GET /repos/{owner}/{repo}/contents/{path}', { path, ref, ...options });
  const read = (path, ref) => contents(path, ref, { mediaType: { format: 'raw' } });
  return { request, contents, read };
}

export async function loadPublishTarget(config) {
  const repository = openRepository(config.github);
  const subdir = config.repository.subdir.replace(/(.*[^/])[/]?$/, '$1/');
  const branch = config.repository.branch || 'heads/master';

  const { object: { sha: ref } } = await repository.request('GET /repos/{owner}/{repo}/git/ref/{ref}', { ref: branch });
  const configText = await repository.read(`${subdir}util2/config.json`, ref);
  return { repository, subdir, branch, ref, sheets: parseSheetConfig(configText) };
}

export async function updateKonopasFiles({ repository, subdir, branch, ref, sheets }, accessToken) {
  const generated = await generateData(sheets, accessToken);
  const { content } = generated.find(file => file.name === 'program.js');
  const program = JSON.parse(content.slice('var program = '.length, -1));
  const scheduleReport = getScheduleReport(program);
  const files = generated.map(({ name, content }) => ({ path: `${subdir}data/${name}`, content }));
  const yearEntries = await repository.contents(subdir.replace(/\/$/, ''), ref);
  const existing = new Set(yearEntries.map(entry => entry.path));
  const dataDir = yearEntries.find(entry => entry.name === 'data' && entry.type === 'dir');
  const settingsPath = `${subdir}util2/pocketSchedule.json`;
  const [dataEntries, utilEntries] = await Promise.all([
    dataDir ? repository.contents(dataDir.path, ref) : [],
    repository.contents(`${subdir}util2`, ref)
  ]);
  for (const entry of dataEntries) existing.add(entry.path);
  const settings = utilEntries.some(entry => entry.path === settingsPath && entry.type === 'file')
    ? parsePocketScheduleSettings(await repository.read(settingsPath, ref))
    : {};
  files.push({ path: `${subdir}pocketSchedule.html`, content: renderPocketSchedule(program, settings).html });
  const current = await Promise.all(files.map(file => existing.has(file.path)
    ? repository.read(file.path, ref)
    : null));
  if (files.every((file, index) => file.content === current[index])) {
    return { changed: false, scheduleReport };
  }

  const manifestPath = `${subdir}konopas.appcache`;
  const manifest = await repository.read(manifestPath, ref);
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  files.push({ path: manifestPath, content: manifest.replace(/^#.*$/m, `# ${now}`) });

  const baseCommit = await repository.request('GET /repos/{owner}/{repo}/git/commits/{sha}', { sha: ref });
  const tree = await repository.request('POST /repos/{owner}/{repo}/git/trees', {
    base_tree: baseCommit.tree.sha,
    tree: files.map(entry => ({
      path: entry.path,
      content: entry.content,
      mode: '100644',
      type: 'blob',
    })),
  });

  const commit = await repository.request('POST /repos/{owner}/{repo}/git/commits', {
    message: 'Scripted publish.',
    tree: tree.sha,
    parents: [ref],
  });

  // Not forced, so GitHub rejects the update if the branch moved since it was read.
  await repository.request('PATCH /repos/{owner}/{repo}/git/refs/{ref}', { ref: branch, sha: commit.sha });
  console.log('Done!');
  return { changed: true, scheduleReport };
}
