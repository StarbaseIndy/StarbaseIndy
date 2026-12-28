export class HttpError extends Error {
  constructor(statusCode, message, cause) {
    super(message, { cause });
    this.statusCode = statusCode;
  }
}

export const withHttpError = (statusCode, message, action) => value => Promise.resolve(value)
  .then(action)
  .catch(cause => { throw new HttpError(statusCode, message, cause); });

export const response = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'text/plain; charset=UTF-8' },
  body,
});

export const errorResponse = err => {
  if (err instanceof HttpError) {
    if (err.statusCode >= 500) {
      console.error(err.message, (err.cause && err.cause.name) || 'Unknown error');
    }
    return response(err.statusCode, err.message);
  }
  console.error('Unexpected publisher error:', (err && err.name) || 'Unknown error');
  return response(500, 'An unexpected error occurred.');
};
