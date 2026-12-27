'use strict';

const wreck = require('@hapi/wreck');
const fs = require('fs');
const { Sha256 } = require('@aws-crypto/sha256-js');
const { defaultProvider } = require('@aws-sdk/credential-provider-node');
const { HttpRequest } = require('@smithy/protocol-http');
const { SignatureV4 } = require('@smithy/signature-v4');

const [endpoint, configFile] = process.argv.slice(2);

Promise.resolve(configFile)
  .then(file => endpoint ? file : Promise.reject('Must specify the configuration endpoint URL'))
  .then(file => file ? fs.readFileSync(configFile, { encoding: 'utf8' }) : Promise.reject('Must specify a JSON configuration file'))
  .then(contents => JSON.parse(contents))
  .then(async config => {
    const url = new URL(endpoint);
    const gatewayRegion = url.hostname.match(/\.execute-api\.([\w-]+)\.amazonaws\.com$/);
    const region = (gatewayRegion && gatewayRegion[1]) || process.env.AWS_REGION;
    if (url.protocol !== 'https:' || !region || url.search || url.hash || url.username || url.password) {
      throw new Error('Specify an HTTPS API Gateway configuration URL and its AWS region.');
    }
    const signer = new SignatureV4({
      credentials: defaultProvider(), region, service: 'execute-api', sha256: Sha256
    });
    const payload = JSON.stringify(config);
    const request = await signer.sign(new HttpRequest({
      method: 'POST', protocol: url.protocol, hostname: url.hostname, path: url.pathname, body: payload,
      headers: { host: url.host, 'content-type': 'application/json' }
    }));
    return wreck.request('POST', url.href, { payload, headers: request.headers });
  })
  .then(async response => {
    const body = (await wreck.read(response)).toString();
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`Configuration upload returned HTTP ${response.statusCode}: ${body}`);
    }
    if (body.startsWith('ERROR:')) {
      throw new Error(body);
    }
    console.log(body);
  })
  .catch(err => {
    console.error('Error:', err.message || err);
    process.exitCode = 1;
  });


