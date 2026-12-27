'use strict';

const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocument } = require('@aws-sdk/lib-dynamodb');

const docClient = DynamoDBDocument.from(new DynamoDBClient({}));

exports.lambdaHandler = async (event) => {
  const promise = Promise.resolve(event.body)
    .then(body => JSON.parse(body))
    .then(config => [`${config.github.reponame}/${config.repository.subdir}`, config])
    .then(([id, value]) => docClient.put({ TableName: process.env.TABLE_NAME, Item: { id, value } }))
    .then(() => 'Configuration written!');

  return promise
    .catch(err => `ERROR: ${err.message || err}`)
    .then(result => ({
      statusCode: 200,
      headers: { 'Content-Type': 'text/html; charset=UTF-8' },
      body: result,
    }));
};
