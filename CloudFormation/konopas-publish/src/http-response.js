'use strict';

class HttpError extends Error {
  constructor(statusCode, message, cause) {
    super(message, { cause });
    this.statusCode = statusCode;
  }
}

const withHttpError = (statusCode, message, action) => value => Promise.resolve(value)
  .then(action)
  .catch(cause => { throw new HttpError(statusCode, message, cause); });

const response = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
  body,
});

const errorResponse = err => {
  if (err instanceof HttpError) {
    if (err.statusCode >= 500) {
      console.error(err.message, (err.cause && err.cause.name) || 'Unknown error');
    }
    return response(err.statusCode, err.message);
  }
  console.error('Unexpected publisher error:', (err && err.name) || 'Unknown error');
  return response(500, 'An unexpected error occurred.');
};

module.exports = { HttpError, withHttpError, response, errorResponse };
