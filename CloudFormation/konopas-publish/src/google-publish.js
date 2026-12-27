'use strict';

const { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } = require('crypto');
const { HttpError } = require('./http-response');

const scope = 'https://www.googleapis.com/auth/drive.file';
const opaque = () => randomBytes(32).toString('base64url');
const same = (a, b) => typeof a === 'string' && typeof b === 'string' &&
  Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const fileIds = sheets => [...new Set(sheets.map(({ key }) => key))];

function settings() {
  const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: secret, GOOGLE_PUBLISH_URL: url,
    PUBLISH_SESSION_KEY: sessionKey } = process.env;
  const key = Buffer.from(sessionKey || '', 'base64');
  const endpoint = url && URL.canParse(url) && new URL(url);
  if (!clientId || !secret || key.length !== 32 || !endpoint || endpoint.protocol !== 'https:' ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error('Google publishing is not configured.');
  }
  return { clientId, secret, url, key };
}

function seal(kind, payload, seconds) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', settings().key, iv);
  cipher.setAAD(Buffer.from(kind));
  const content = Buffer.concat([cipher.update(JSON.stringify({ ...payload, exp: Date.now() + seconds * 1000 })), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), content]).toString('base64url');
}

function unseal(kind, value) {
  return Promise.resolve().then(() => {
    const data = Buffer.from(value || '', 'base64url');
    const cipher = createDecipheriv('aes-256-gcm', settings().key, data.subarray(0, 12));
    cipher.setAAD(Buffer.from(kind));
    cipher.setAuthTag(data.subarray(12, 28));
    const decoded = JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]));
    if (decoded.exp <= Date.now()) throw new Error('Expired');
    return decoded;
  }).catch(() => { throw new HttpError(401, 'Your Google sign-in expired or was invalid. Start again.'); });
}

function startConsent(target, ids) {
  const { clientId, url } = settings();
  const state = opaque();
  const verifier = opaque();
  const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  auth.search = new URLSearchParams({
    client_id: clientId, redirect_uri: url, scope, state, response_type: 'code',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'
  });
  if (ids.length) {
    auth.searchParams.set('prompt', 'consent');
    auth.searchParams.set('trigger_onepick', 'true');
    auth.searchParams.set('file_ids', ids.join(','));
    if (ids.length > 1) auth.searchParams.set('allow_multiple', 'true');
  }
  return { location: auth.href, pending: seal('pending', { target, state, verifier, ids }, 600) };
}

async function googleJson(url, options) {
  const result = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!result.ok) {
    if ([401, 403, 404].includes(result.status)) {
      throw new HttpError(result.status === 401 ? 401 : 403, 'Google denied access. Sign in or grant access to the configured sheet.');
    }
    throw new HttpError(502, 'Google could not complete the request.');
  }
  return result.json();
}

function drive(query, token) {
  return googleJson(`https://www.googleapis.com/drive/v3/${query}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
}

async function finishConsent(query, cookie) {
  const pending = await unseal('pending', cookie);
  if (!same(pending.state, query.state) || typeof query.code !== 'string' || !query.code) {
    throw new HttpError(401, 'Google sign-in was cancelled or did not match this session.');
  }
  const selected = new Set((query.picked_file_ids || '').split(','));
  if (!pending.ids.every(id => selected.has(id))) throw new HttpError(403, 'Select all configured spreadsheets.');
  const { clientId, secret, url } = settings();
  const { access_token: token, expires_in: expires } = await googleJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: clientId, client_secret: secret, redirect_uri: url, code: query.code,
      code_verifier: pending.verifier, grant_type: 'authorization_code'
    })
  });
  if (!token || !Number.isFinite(expires) || expires <= 0) throw new HttpError(401, 'Google did not authorize a session.');
  const { user } = await drive('about?fields=user(permissionId)', token);
  if (!user || !user.permissionId) throw new HttpError(401, 'Google did not identify the signed-in user.');
  const csrf = opaque();
  const maxAge = Math.min(expires, 600);
  return { target: pending.target, csrf, maxAge, session: seal('session', {
    target: pending.target, csrf, token, user: user.permissionId
  }, maxAge) };
}

async function checkSheetAccess(sheets, mode, token) {
  if (!['readers', 'editors'].includes(mode)) throw new Error('Unknown publishing policy.');
  await Promise.all(fileIds(sheets).map(async id => {
    const fields = 'mimeType,trashed,capabilities(canEdit)';
    const file = await drive(`files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=${encodeURIComponent(fields)}`, token);
    if (file.trashed || file.mimeType !== 'application/vnd.google-apps.spreadsheet' ||
        (mode === 'editors' && (!file.capabilities || file.capabilities.canEdit !== true))) {
      throw new HttpError(403, mode === 'editors'
        ? 'Only users who can edit every source spreadsheet may publish.'
        : 'You need access to every source spreadsheet to publish.');
    }
  }));
}

module.exports = { settings, same, fileIds, unseal, startConsent, finishConsent, checkSheetAccess };
