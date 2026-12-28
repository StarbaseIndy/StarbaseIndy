'use strict';

const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { test } = require('node:test');
const { DynamoDBDocument } = require('../src/node_modules/@aws-sdk/lib-dynamodb');
const git = require('../src/konopas-git');

test('publishing creates or updates pocket HTML with or without room settings', async t => {
  const requireFromPublisher = createRequire(require.resolve('../src/konopas-git'));
  const details = { date: '2026-11-27', time: '10:00', mins: '30' };
  const program = [
    { ...details, id: '1', loc: ['Bridge'], title: 'Welcome' },
    { ...details, id: '2', loc: ['Lounge'], title: 'Social Hour' }
  ];
  const generated = [
    { name: 'program.js', content: `var program = ${JSON.stringify(program)};` },
    { name: 'people.js', content: 'var people = [];' }
  ];
  t.mock.method(requireFromPublisher('konopas-tools/generateData.js'), 'generateData', async () => generated);
  const ref = 'target-commit';
  const settingsPath = '2025/util2/pocketSchedule.json';
  const pocketPath = '2025/pocketSchedule.html';
  const files = new Map([
    ...generated.map(file => [`2025/data/${file.name}`, file.content]),
    ['2025/konopas.appcache', 'CACHE MANIFEST\n# old timestamp\n'],
    [pocketPath, 'old pocket schedule']
  ]);
  const tree = t.mock.fn(async () => ({ sha: 'new-tree' }));
  const commit = t.mock.fn(async () => ({ sha: 'new-commit' }));
  const update = t.mock.fn(async () => {});
  const repo = {
    contents: path => ({
      fetch: async options => {
        assert.deepEqual(options, { ref });
        const entries = new Set([...files.keys()].filter(file => file.startsWith(`${path}/`))
          .map(file => file.slice(path.length + 1).split('/')[0]));
        return { items: [...entries].map(name => ({
          name, path: `${path}/${name}`, type: files.has(`${path}/${name}`) ? 'file' : 'dir'
        })) };
      },
      read: async options => {
        assert.deepEqual(options, { ref });
        assert.ok(files.has(path), `Unexpected read: ${path}`);
        return files.get(path);
      }
    }),
    git: {
      commits: Object.assign(sha => {
        assert.equal(sha, ref);
        return { fetch: async () => ({ tree: { sha: 'base-tree' } }) };
      }, { create: commit }),
      trees: { create: tree }
    }
  };
  const publish = () => git.updateKonopasFiles({ repo, subdir: '2025/', main: { update }, ref, sheets: [] }, 'token');
  for (const useSettings of [false, true]) {
    if (useSettings) {
      files.set(settingsPath, '{"exclude":["Lounge"]}');
      files.delete(pocketPath);
    }
    assert.equal((await publish()).changed, true);
    const { tree: entries, base_tree } = tree.mock.calls.at(-1).arguments[0];
    assert.equal(base_tree, 'base-tree');
    const pocket = entries.find(entry => entry.path === pocketPath);
    assert.match(pocket.content, /Bridge[\s\S]*Welcome/);
    assert.equal(pocket.content.includes('Social Hour'), !useSettings);
    assert.match(entries.find(entry => entry.path === '2025/konopas.appcache').content, /^# \d{4}-/m);
    assert.deepEqual(commit.mock.calls.at(-1).arguments[0].parents, [ref]);
    assert.deepEqual(update.mock.calls.at(-1).arguments[0], { sha: 'new-commit' });
    files.set(pocketPath, pocket.content);
    const unchanged = await publish();
    assert.equal(unchanged.changed, false);
    assert.match(unchanged.scheduleReport, /No overlapped events found/);
  }
  assert.equal(tree.mock.callCount(), 2);
  assert.equal(commit.mock.callCount(), 2);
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
  const sheets = [{ key: 'first-sheet' }, { key: 'second-sheet' }, { key: 'second-sheet' }];
  let mode;
  let canEdit = true;
  let denied;
  let changed = true;
  const checks = [];
  t.mock.method(DynamoDBDocument.prototype, 'get', async () => ({ Item: { value: { publishAccess: mode } } }));
  t.mock.method(git, 'loadPublishTarget', async () => ({ sheets }));
  const update = t.mock.method(git, 'updateKonopasFiles', async (resolved, token) => {
    assert.equal(resolved.sheets, sheets);
    assert.equal(token, 'google-access-token');
    return { changed, scheduleReport: 'Room overlap: <Title>\nUse Room.a and Room.b for separate areas.' };
  });
  t.mock.method(globalThis, 'fetch', async (uri, options) => {
    const url = new URL(uri);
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

  const { lambdaHandler } = require('../src/publish');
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
  assert.equal(update.mock.callCount(), 0);

  canEdit = false;
  assert.equal((await post(session, csrf)).statusCode, 403);
  assert.equal(update.mock.callCount(), 0);
  mode = 'readers';
  const published = await post(session, csrf);
  assert.equal(published.statusCode, 200);
  assert.match(published.body, /Guide updates published/);
  assert.match(published.body, /<pre>Room overlap: &lt;Title&gt;\nUse Room\.a and Room\.b for separate areas\.<\/pre>/);
  assert.deepEqual(checks.slice(-2), ['first-sheet', 'second-sheet']);
  denied = 'second-sheet';
  assert.equal((await post(session, csrf)).statusCode, 403);
  assert.equal(update.mock.callCount(), 1);
  denied = undefined;
  canEdit = true;
  mode = 'editors';
  changed = false;
  const unchanged = await post(session, csrf);
  assert.equal(unchanged.statusCode, 200);
  assert.match(unchanged.body, /Guide files are unchanged; no commit was created/);
  assert.match(unchanged.body, /Use Room\.a and Room\.b for separate areas/);
  assert.equal(update.mock.callCount(), 2);
});
