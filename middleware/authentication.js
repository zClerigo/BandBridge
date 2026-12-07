import { CredentialValidationError, normalizeEmail } from '../data/credentials.js';

export function getSessionUser(session) {
  const account = session?.user;
  if (!account || typeof account !== 'object' || Array.isArray(account)) return null;

  const { id, email, firstName, lastName } = account;
  if (typeof id !== 'string' || !id.trim() || typeof firstName !== 'string' || typeof lastName !== 'string') {
    return null;
  }

  try {
    return { id, email: normalizeEmail(email), firstName, lastName };
  } catch (error) {
    if (error instanceof CredentialValidationError) return null;
    throw error;
  }
}

export function exposeSessionUser(req, res, next) {
  const user = getSessionUser(req.session);
  res.locals.user = user;
  if (user) {
    res.locals.accountName = [user.firstName, user.lastName].filter(Boolean).join(' ') || 'Account';
    res.set('Cache-Control', 'private, no-store');
  }
  next();
}

export function requireAuthentication(req, res, next) {
  if (getSessionUser(req.session)) return next();

  if (req.method === 'GET' && req.accepts(['html', 'json']) === 'html') {
    return res.redirect(302, '/login');
  }
  return res.status(401).json({ error: 'Authentication required.' });
}

export function redirectIfAuthenticated(req, res, next) {
  if (!getSessionUser(req.session)) return next();

  return res.redirect(req.method === 'POST' ? 303 : 302, '/discovery');
}
