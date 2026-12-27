'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { DynamoDBDocument } = require('../src/node_modules/@aws-sdk/lib-dynamodb');
const git = require('../src/konopas-git');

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
  const checks = [];
  t.mock.method(DynamoDBDocument.prototype, 'get', async () => ({ Item: { value: { publishAccess: mode } } }));
  t.mock.method(git, 'loadPublishTarget', async () => ({ sheets }));
  const update = t.mock.method(git, 'updateKonopasFiles', async (resolved, token) => {
    assert.equal(resolved.sheets, sheets);
    assert.equal(token, 'google-access-token');
    return true;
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
  assert.equal((await post(session, csrf)).statusCode, 200);
  assert.deepEqual(checks.slice(-2), ['first-sheet', 'second-sheet']);
  denied = 'second-sheet';
  assert.equal((await post(session, csrf)).statusCode, 403);
  assert.equal(update.mock.callCount(), 1);
  denied = undefined;
  canEdit = true;
  mode = 'editors';
  assert.equal((await post(session, csrf)).statusCode, 200);
  assert.equal(update.mock.callCount(), 2);
});
