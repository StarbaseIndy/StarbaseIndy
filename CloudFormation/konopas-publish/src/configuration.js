'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocument } = require('@aws-sdk/lib-dynamodb');
const { HttpError, withHttpError, response, errorResponse } = require('./http-response');

const docClient = DynamoDBDocument.from(new DynamoDBClient({}));
const validSheet = sheet => sheet && typeof sheet.key === 'string' && sheet.key.trim() &&
  (typeof sheet.gid === 'string' || Number.isSafeInteger(sheet.gid)) && /^\d+$/.test(String(sheet.gid));

exports.lambdaHandler = async (event) => {
  return Promise.resolve()
    .then(withHttpError(400, 'Expected a JSON configuration.', () => JSON.parse(event.body)))
    .then(config => {
      const { github, repository, gdrive } = config || {};
      if (!github || !repository || !gdrive ||
          ![github.reponame, github.username, github.token, repository.subdir]
            .every(value => typeof value === 'string' && value.trim()) ||
          (repository.branch !== undefined && typeof repository.branch !== 'string') ||
          !validSheet(gdrive.program) || !validSheet(gdrive.people)) {
        throw new HttpError(400, 'Expected GitHub repository credentials, a subdirectory, and both spreadsheet keys and tab IDs.');
      }

      return { id: `${github.reponame}/${repository.subdir}`, value: config };
    })
    .then(withHttpError(500, 'Could not store configuration.', Item =>
      docClient.put({ TableName: process.env.TABLE_NAME, Item })))
    .then(() => response(200, 'Configuration written!'))
    .catch(errorResponse);
};
