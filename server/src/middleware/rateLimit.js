import rateLimit from 'express-rate-limit';

const base = { standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Too many requests. Please slow down and try again shortly.' } };
export const apiLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 300 });
export const authLimiter = rateLimit({ ...base, windowMs: 15 * 60_000, limit: 20 });
export const writeLimiter = rateLimit({ ...base, windowMs: 60_000, limit: 60 });
