import { promisify } from 'node:util';
import { Router } from 'express';
import { sessionCookieName, sessionCookieOptions } from '../config/sessionSettings.js';
import { authentication } from '../data/index.js';
import { redirectIfAuthenticated } from '../middleware/authentication.js';

const router = Router();
const invalidCredentials = 'Invalid email or password.';

function renderLogin(res, status, form = {}) {
  return res.set('Cache-Control', 'no-store').status(status).render('login', { title: 'Log in to BandBridge', ...form });
}

router.get('/', redirectIfAuthenticated, (_req, res) => renderLogin(res, 200));

router.post('/', redirectIfAuthenticated, async (req, res) => {
  const { email, password } = req.body ?? {};
  const retainedEmail = typeof email === 'string' ? email.slice(0, 254) : '';

  try {
    const user = await authentication.authenticateUser(email, password);
    if (!user) return renderLogin(res, 401, { email: retainedEmail, errorMessage: invalidCredentials });

    await promisify(req.session.regenerate).call(req.session);
    req.session.user = user;
    try {
      await promisify(req.session.save).call(req.session);
    } catch (error) {
      delete req.session.user;
      throw error;
    }
    return res.redirect(303, '/discovery');
  } catch (error) {
    if (error instanceof authentication.CredentialValidationError) {
      return renderLogin(res, 400, { email: retainedEmail, errorMessage: invalidCredentials });
    }
    console.error('Unable to log in to BandBridge.', error?.name);
    return renderLogin(res, 500, { email: retainedEmail, errorMessage: 'Login is temporarily unavailable. Please try again.' });
  }
});

export function handleLoginBodyError(error, req, res, next) {
  if (req.method === 'POST' && req.path === '/' && error.status >= 400 && error.status < 500) {
    return renderLogin(res, error.status, { errorMessage: invalidCredentials });
  }
  return next(error);
}

export async function logout(req, res) {
  try {
    if (req.session) await promisify(req.session.destroy).call(req.session);
    res.clearCookie(sessionCookieName, sessionCookieOptions);
    return res.redirect(303, '/');
  } catch (error) {
    console.error('Unable to log out of BandBridge.', error?.name);
    return res.status(500).send('Logout is temporarily unavailable. Please try again.');
  }
}

export default router;
