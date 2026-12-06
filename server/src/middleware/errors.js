import { AppError } from '../utils/http.js';

export const notFoundHandler = (_req, _res, next) => next(new AppError(404, 'Route not found'));

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err.type === 'entity.parse.failed') err = new AppError(400, 'Malformed JSON body');
  // Postgres unique violation / bad uuid
  if (err.code === '23505') err = new AppError(409, 'That value is already taken.');
  if (err.code === '22P02') err = new AppError(400, 'Invalid identifier.');
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', req.method, req.originalUrl, err);
  const expected = err instanceof AppError; // AppErrors carry user-safe messages, even 503 (e.g. LiveKit not configured)
  res.status(status).json({ error: status >= 500 && !expected ? 'Something went wrong on our side.' : err.message, details: err.details });
}
