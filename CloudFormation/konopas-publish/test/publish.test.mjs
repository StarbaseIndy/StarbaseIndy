import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { loadPublishTarget, updateKonopasFiles } from '../src/konopas-git.js';
import { lambdaHandler } from '../src/publish.js';

// Resolve packages from the publisher so mocks apply to the instances it imports.
const requireFromPublisher = createRequire(new URL('../src/publish.js', import.meta.url));
const { DynamoDBDocument } = requireFromPublisher('@aws-sdk/lib-dynamodb');
const konopasData = requireFromPublisher('konopas-tools/generateData.js');

const github = { token: 'github-token', username: 'Owner', reponame: 'Repo' };
const details = { date: '2026-11-27', time: '10:00', mins: '30' };

function mockData(t, program) {
  return t.mock.method(konopasData, 'generateData', async () => [
    { name: 'program.js', content: `var program = ${JSON.stringify(program)};` },
    { name: 'people.js', content: 'var people = [];' }
  ]);
}

function fakeGitHub(subdirFiles) {
  const files = new Map(Object.entries({
    '2025/util2/config.json': JSON.stringify([
      { key: 'first-sheet', gid: 0, path: '../data', name: 'program' },
      { key: 'second-sheet', gid: 1, path: '../data', name: 'people' }
    ]),
    '2025/konopas.appcache': 'CACHE MANIFEST\n# old timestamp\n',
    ...subdirFiles
  }));
  const repository = { files, head: 'commit-0', trees: [], commits: [] };

  repository.respond = (url, { method, headers, body }) => {
    assert.equal(headers.authorization, 'token github-token');
    const route = `${method} ${decodeURIComponent(url.pathname.replace('/repos/Owner/Repo/', ''))}`;
    const json = body && JSON.parse(body);
    if (route === 'GET git/ref/heads/master') return Response.json({ object: { sha: repository.head } });
    if (route === `GET git/commits/${repository.head}`) return Response.json({ tree: { sha: 'base-tree' } });
    if (route === 'POST git/trees') {
      repository.trees.push(json);
      return Response.json({ sha: 'new-tree' }, { status: 201 });
    }
    if (route === 'POST git/commits') {
      repository.commits.push(json);
      return Response.json({ sha: `commit-${repository.commits.length}` }, { status: 201 });
    }
    if (route === 'PATCH git/refs/heads/master') {
      for (const { path, content } of repository.trees.at(-1).tree) files.set(path, content);
      repository.head = json.sha;
      return Response.json({ object: { sha: json.sha } });
    }

    assert.ok(route.startsWith('GET contents/'), `Unexpected GitHub request: ${route}`);
    assert.equal(url.searchParams.get('ref'), repository.head);
    const path = route.slice('GET contents/'.length);
    if (headers.accept.includes('raw')) {
      assert.ok(files.has(path), `Unexpected read: ${path}`);
      return new Response(files.get(path), { headers: { 'content-type': 'application/vnd.github.raw; charset=utf-8' } });
    }
    const names = new Set([...files.keys()].filter(file => file.startsWith(`${path}/`))
      .map(file => file.slice(path.length + 1).split('/')[0]));
    return Response.json([...names].map(name => ({
      name, path: `${path}/${name}`, type: files.has(`${path}/${name}`) ? 'file' : 'dir'
    })));
  };
  return repository;
}

test('publishing creates or updates pocket HTML with or without room settings', async t => {
  mockData(t, [
    { ...details, id: '1', loc: ['Bridge'], title: 'Welcome' },
    { ...details, id: '2', loc: ['Lounge'], title: 'Social Hour' }
  ]);
  const pocketPath = '2025/pocketSchedule.html';
  const repository = fakeGitHub({ [pocketPath]: 'old pocket schedule' });
  t.mock.method(globalThis, 'fetch', async (uri, options) => repository.respond(new URL(uri), options));
  const publish = async () => updateKonopasFiles(
    await loadPublishTarget({ github, repository: { subdir: '2025' } }), 'token');

  for (const useSettings of [false, true]) {
    if (useSettings) {
      repository.files.set('2025/util2/pocketSchedule.json', '{"exclude":["Lounge"]}');
      repository.files.delete(pocketPath);
    }
    const parent = repository.head;
    assert.equal((await publish()).changed, true);
    const { tree, base_tree } = repository.trees.at(-1);
    assert.equal(base_tree, 'base-tree');
    const pocket = tree.find(entry => entry.path === pocketPath);
    assert.match(pocket.content, /Bridge[\s\S]*Welcome/);
    assert.equal(pocket.content.includes('Social Hour'), !useSettings);
    assert.match(tree.find(entry => entry.path === '2025/konopas.appcache').content, /^# \d{4}-/m);
    assert.deepEqual(repository.commits.at(-1), { message: 'Scripted publish.', tree: 'new-tree', parents: [parent] });
    assert.equal(repository.head, `commit-${repository.commits.length}`);
    const unchanged = await publish();
    assert.equal(unchanged.changed, false);
    assert.match(unchanged.scheduleReport, /No overlapped events found/);
  }
  assert.equal(repository.trees.length, 2);
  assert.equal(repository.commits.length, 2);
});

test('only an authenticated, authorized POST can publish the configured files', async t => {
  const endpoint = 'https://example.test/Prod/publish';
  Object.assign(process.env, {
    GOOGLE_CLIENT_ID: 'test-client',
    GOOGLE_CLIENT_SECRET: 'test-secret',
    GOOGLE_PUBLISH_URL: endpoint,
    PUBLISH_SESSION_KEY: Buffer.alloc(32, 7).toString('base64')
  });
  const target = { convention: 'Test', year: '2099' };
  let mode;
  let canEdit = true;
  let denied;
  const checks = [];
  const repository = fakeGitHub();
  const generate = mockData(t, [
    { ...details, id: '1', loc: ['Bridge'], title: 'Welcome <Title>' },
    { ...details, id: '2', loc: ['Bridge'], title: 'Social Hour' }
  ]);
  t.mock.method(DynamoDBDocument.prototype, 'get', async () => ({
    Item: { value: { publishAccess: mode, github, repository: { subdir: '2025' } } }
  }));
  t.mock.method(globalThis, 'fetch', async (uri, options) => {
    const url = new URL(uri);
    if (url.hostname === 'api.github.com') return repository.respond(url, options);
    if (url.hostname === 'oauth2.googleapis.com') {
      assert.equal(options.body.get('redirect_uri'), endpoint);
      assert.ok(options.body.get('code_verifier'));
      return Response.json({ access_token: 'google-access-token', expires_in: 3600 });
    }
    assert.equal(options.headers.Authorization, 'Bearer google-access-token');
    if (url.pathname.endsWith('/about')) return Response.json({ user: { permissionId: 'user-id' } });
    const file = url.pathname.split('/').pop();
    checks.push(file);
    if (file === denied) return new Response('', { status: 404 });
    return Response.json({ mimeType: 'application/vnd.google-apps.spreadsheet', capabilities: { canEdit } });
  });

  const get = (query, cookie) => lambdaHandler({
    httpMethod: 'GET', queryStringParameters: query, headers: { cookie: cookie || '' }
  });
  const post = (cookie, csrf) => lambdaHandler({
    httpMethod: 'POST', queryStringParameters: target, headers: { cookie },
    body: new URLSearchParams({ csrf }).toString()
  });
  const cookieFrom = (result, index) => result.multiValueHeaders['Set-Cookie'][index].split(';')[0];

  assert.equal((await get(target)).statusCode, 200);
  assert.equal((await post('', 'fake')).statusCode, 401);
  const grant = await get({ ...target, action: 'grant' });
  assert.equal(grant.statusCode, 302);
  const auth = new URL(grant.headers.Location);
  assert.equal(auth.searchParams.get('file_ids'), 'first-sheet,second-sheet');
  assert.equal(auth.searchParams.get('trigger_onepick'), 'true');
  const pending = cookieFrom(grant, 0);
  assert.equal((await get({ code: 'code', state: 'wrong' }, pending)).statusCode, 401);
  const callback = { code: 'code', state: auth.searchParams.get('state') };
  assert.equal((await get({ ...callback, picked_file_ids: 'first-sheet' }, pending)).statusCode, 403);
  const signedIn = await get({ ...callback, picked_file_ids: 'first-sheet,second-sheet' }, pending);
  assert.equal(signedIn.statusCode, 200);
  assert.doesNotMatch(signedIn.body, /google-access-token/);
  const session = cookieFrom(signedIn, 1);
  const csrf = signedIn.body.match(/name="csrf" value="([^"]+)"/)[1];
  assert.equal((await post(session, 'wrong')).statusCode, 403);
  assert.equal(generate.mock.callCount(), 0);

  canEdit = false;
  assert.equal((await post(session, csrf)).statusCode, 403);
  assert.equal(generate.mock.callCount(), 0);
  mode = 'readers';
  const published = await post(session, csrf);
  assert.equal(published.statusCode, 200);
  assert.match(published.body, /Guide updates published/);
  assert.match(published.body, /Welcome &lt;Title&gt;/);
  assert.doesNotMatch(published.body, /<Title>/);
  assert.match(published.body, /such as Room\.a and Room\.b/);
  assert.equal(generate.mock.calls.at(-1).arguments[1].accessToken, 'google-access-token');
  assert.deepEqual(checks.slice(-2), ['first-sheet', 'second-sheet']);
  denied = 'second-sheet';
  assert.equal((await post(session, csrf)).statusCode, 403);
  assert.equal(generate.mock.callCount(), 1);
  denied = undefined;
  canEdit = true;
  mode = 'editors';
  const unchanged = await post(session, csrf);
  assert.equal(unchanged.statusCode, 200);
  assert.match(unchanged.body, /Guide files are unchanged; no commit was created/);
  assert.match(unchanged.body, /such as Room\.a and Room\.b/);
  assert.equal(generate.mock.callCount(), 2);
  assert.equal(repository.commits.length, 1);
});
