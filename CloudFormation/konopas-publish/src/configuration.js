'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocument } = require('@aws-sdk/lib-dynamodb');
const { HttpError, withHttpError, response, errorResponse } = require('./http-response');

const docClient = DynamoDBDocument.from(new DynamoDBClient({}));
exports.lambdaHandler = async (event) => {
  return Promise.resolve()
    .then(withHttpError(400, 'Expected a JSON configuration.', () => JSON.parse(event.body)))
    .then(config => {
      const { github, repository, publishAccess = 'editors' } = config || {};
      if (!github || !repository ||
          ![github.reponame, github.username, github.token, repository.subdir]
            .every(value => typeof value === 'string' && value.trim()) ||
          (repository.branch !== undefined && typeof repository.branch !== 'string')) {
        throw new HttpError(400, 'Expected GitHub repository credentials and a subdirectory.');
      }
      if (!['editors', 'readers'].includes(publishAccess)) {
        throw new HttpError(400, 'publishAccess must be editors or readers.');
      }

      return { id: `${github.reponame}/${repository.subdir}`, value: { github, repository, publishAccess } };
    })
    .then(withHttpError(500, 'Could not store configuration.', Item =>
      docClient.put({ TableName: process.env.TABLE_NAME, Item })))
    .then(() => response(200, 'Configuration written!'))
    .catch(errorResponse);
};
