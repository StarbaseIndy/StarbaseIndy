'use strict';

const wreck = require('@hapi/wreck');
const fs = require('fs');

const [endpoint, configFile] = process.argv.slice(2);

Promise.resolve(configFile)
  .then(file => endpoint ? file : Promise.reject('Must specify the configuration endpoint URL'))
  .then(file => file ? fs.readFileSync(configFile, { encoding: 'utf8' }) : Promise.reject('Must specify a JSON configuration file'))
  .then(contents => JSON.parse(contents))
  .then(payload => wreck.request('POST', endpoint, { payload }))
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


