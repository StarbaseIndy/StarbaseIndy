'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocument } = require('@aws-sdk/lib-dynamodb');
const { HttpError, withHttpError, response, errorResponse } = require('./http-response');
const { updateKonopasFiles } = require('./konopas-git');

const docClient = DynamoDBDocument.from(new DynamoDBClient({}));

exports.lambdaHandler = async (event) => {
  const { convention, year } = event.queryStringParameters || {};
  const id = `${convention}/${year}`;
  return Promise.resolve()
    .then(() => {
      if (typeof convention !== 'string' || !convention.trim() ||
          typeof year !== 'string' || !year.trim()) {
        throw new HttpError(400, 'You must specify query params "convention" and "year".');
      }
    })
    .then(withHttpError(500, 'Could not read configuration.', () =>
      docClient.get({ TableName: process.env.TABLE_NAME, Key: { id } })))
    .then(({ Item }) => {
      if (!Item) {
        throw new HttpError(404, `Could not find configuration for ${id}.`);
      }
      return Item.value;
    })
    .then(withHttpError(502, 'Could not publish KonOpas metadata. Check the publisher logs.', updateKonopasFiles))
    .then(changed => response(200, changed
      ? 'KonOpas metadata files have been written to your GitHub repository.'
      : 'KonOpas metadata is unchanged; no commit was created.'))
    .catch(errorResponse);
};
