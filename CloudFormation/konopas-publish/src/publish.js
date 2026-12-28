'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocument } = require('@aws-sdk/lib-dynamodb');
const { HttpError, errorResponse } = require('./http-response');
const { loadPublishTarget, updateKonopasFiles } = require('./konopas-git');
const google = require('./google-publish');

const db = DynamoDBDocument.from(new DynamoDBClient({}));
const pendingCookie = '__Host-konopas-auth';
const sessionCookie = '__Host-konopas-session';
const cookie = (name, value, age) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}`;
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const headers = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': 'default-src \'none\'; form-action \'self\'; frame-ancestors \'none\'',
  'X-Content-Type-Options': 'nosniff'
};
const getCookie = (event, name) => {
  const raw = Object.entries(event.headers || {}).find(([key]) => key.toLowerCase() === 'cookie');
  const entry = (raw ? raw[1] : '').split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  return entry && entry.slice(name.length + 1);
};

function html(statusCode, content, cookies = []) {
  return {
    statusCode, headers: { ...headers, 'Content-Type': 'text/html; charset=UTF-8' },
    multiValueHeaders: { 'Set-Cookie': cookies },
    body: `<!doctype html><html lang="en"><meta charset="utf-8"><title>Publish guide</title><h1>Publish guide</h1>${content}</html>`
  };
}

function actionUrl(target, action) {
  const url = new URL(google.settings().url);
  url.search = new URLSearchParams({ ...target, ...(action ? { action } : {}) });
  return escapeHtml(url.href);
}

async function configuration({ convention, year }) {
  const id = `${convention}/${year}`;
  const { Item } = await db.get({ TableName: process.env.TABLE_NAME, Key: { id }, ConsistentRead: true });
  if (!Item || !Item.value) throw new HttpError(404, 'This guide is not registered for publishing.');
  return Item.value;
}

async function get(event) {
  const query = event.queryStringParameters || {};
  if (query.state || query.code || query.error) {
    const { target, csrf, maxAge, session } = await google.finishConsent(query, getCookie(event, pendingCookie));
    return html(200, `<p>Signed in with Google for ${escapeHtml(target.convention)} ${escapeHtml(target.year)}.</p>
      <form method="post" action="${actionUrl(target)}"><input type="hidden" name="csrf" value="${escapeHtml(csrf)}">
      <button type="submit">Publish guide</button></form>
      <p>First time, or has access changed? <a href="${actionUrl(target, 'grant')}">Grant access to the configured spreadsheets</a>.</p>`,
    [cookie(pendingCookie, '', 0), cookie(sessionCookie, session, maxAge)]);
  }
  const { convention, year, action } = query;
  if (!/^[\w.-]{1,100}$/.test(convention || '') || !/^\d{4}$/.test(year || '')) {
    throw new HttpError(400, 'Specify a convention and four-digit year.');
  }
  const target = { convention, year };
  if (!action) {
    return html(200, `<p>Publish ${escapeHtml(convention)} ${escapeHtml(year)} using your Google account.</p>
      <p><a href="${actionUrl(target, 'grant')}">Sign in and grant spreadsheet access</a> (first time)</p>
      <p><a href="${actionUrl(target, 'signin')}">Sign in with existing access</a></p>`);
  }
  if (!['signin', 'grant'].includes(action)) throw new HttpError(400, 'Unknown sign-in action.');
  const config = await configuration(target);
  const ids = action === 'grant' ? google.fileIds((await loadPublishTarget(config)).sheets) : [];
  const { location, pending } = google.startConsent(target, ids);
  return {
    statusCode: 302, headers: { ...headers, Location: location },
    multiValueHeaders: { 'Set-Cookie': [cookie(pendingCookie, pending, 600)] }, body: ''
  };
}

async function publish(event) {
  const session = await google.unseal('session', getCookie(event, sessionCookie));
  const body = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString() : event.body || '';
  const csrf = new URLSearchParams(body).get('csrf');
  const query = event.queryStringParameters || {};
  if (!google.same(csrf, session.csrf) || query.convention !== session.target.convention || query.year !== session.target.year) {
    throw new HttpError(403, 'This publish request did not match your Google session.');
  }
  const config = await configuration(session.target);
  const target = await loadPublishTarget(config);
  await google.checkSheetAccess(target.sheets, config.publishAccess === undefined ? 'editors' : config.publishAccess, session.token);
  const { changed, scheduleReport } = await updateKonopasFiles(target, session.token).catch(err => {
    const status = err && err.data && err.data.res && err.data.res.statusCode;
    if ([401, 403, 404].includes(status)) throw new HttpError(403, 'Your Google account cannot read all configured tabs.');
    throw new HttpError(502, 'Could not generate or publish guide data. Check the publisher logs.', err);
  });
  const status = changed ? 'Guide updates published.' : 'Guide files are unchanged; no commit was created.';
  return html(200, `<p>${status}</p><h2>Schedule report</h2><pre>${escapeHtml(scheduleReport)}</pre>`,
    [cookie(sessionCookie, '', 0)]);
}

exports.lambdaHandler = async event => Promise.resolve()
  .then(() => {
    if (event.httpMethod === 'GET') return get(event);
    if (event.httpMethod === 'POST') return publish(event);
    throw new HttpError(405, 'Use GET to sign in and POST to publish.');
  })
  .catch(err => {
    const result = errorResponse(err);
    return html(result.statusCode, `<p>${escapeHtml(result.body)}</p>`);
  });
