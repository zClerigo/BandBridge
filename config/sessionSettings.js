import { randomBytes } from 'node:crypto';

const isProduction = process.env.NODE_ENV === 'production';
const configuredSecret = process.env.SESSION_SECRET;

if (isProduction && (!configuredSecret?.trim() || Buffer.byteLength(configuredSecret) < 32)) {
  throw new Error('Set SESSION_SECRET to a random secret at least 32 bytes long in production.');
}

export const sessionCookieName = 'bandbridge.sid';
export const sessionCookieOptions = { path: '/', httpOnly: true, sameSite: 'lax', secure: isProduction };
export const sessionOptions = {
  name: sessionCookieName,
  secret: configuredSecret?.trim() ? configuredSecret : randomBytes(32),
  resave: false,
  saveUninitialized: false,
  cookie: { ...sessionCookieOptions, maxAge: 8 * 60 * 60 * 1000 }
};
