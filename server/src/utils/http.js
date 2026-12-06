export class AppError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}
export const notFound = (what = 'Resource') => new AppError(404, `${what} not found`);
export const forbidden = (m = 'You do not have access to this resource') => new AppError(403, m);
export const badRequest = (m, d) => new AppError(400, m, d);
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
