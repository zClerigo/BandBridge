import { Router } from 'express';
import { registration } from '../data/index.js';
import { redirectIfAuthenticated } from '../middleware/authentication.js';

const router = Router();
const retainedFields = ['firstName', 'lastName', 'email', 'city', 'state'];

function renderForm(res, status, values = {}) {
  return res.status(status).render('register', { title: 'Create a BandBridge account', ...values });
}

router.get('/', redirectIfAuthenticated, (req, res) => {
  renderForm(res, 200, { registered: req.query.created === '1' });
});

router.post('/', redirectIfAuthenticated, async (req, res) => {
  const form = Object.fromEntries(retainedFields.map((field) => {
    const value = req.body?.[field];
    return [field, typeof value === 'string' ? value.slice(0, 254) : ''];
  }));

  try {
    await registration.createUser(req.body);
    res.redirect(303, '/register?created=1');
  } catch (error) {
    if (error instanceof registration.RegistrationValidationError) {
      return renderForm(res, 400, { form, errorMessage: error.message });
    }
    if (error instanceof registration.DuplicateEmailError) {
      return renderForm(res, 409, { form, errorMessage: error.message });
    }
    console.error('Unable to create a BandBridge account.', error?.name);
    return renderForm(res, 500, { form, errorMessage: 'Registration is temporarily unavailable. Please try again.' });
  }
});

export function handleRegistrationBodyError(error, req, res, next) {
  if (req.method === 'POST' && req.path === '/' && error.status >= 400 && error.status < 500) {
    return renderForm(res, error.status, { errorMessage: 'The registration form could not be read. Check your input and try again.' });
  }
  return next(error);
}

export default router;
