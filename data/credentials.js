export const emailCollation = { locale: 'en', strength: 2 };
export const bcryptCost = 12;

export class CredentialValidationError extends Error {}

export function normalizeEmail(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 254) {
    throw new CredentialValidationError('Email must be between 1 and 254 characters.');
  }

  const email = text.toLowerCase();
  const [local, domain, extra] = email.split('@');
  const validLocal = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
  const validDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (extra !== undefined || !domain || local.length > 64 || !validLocal.test(local) || !validDomain.test(domain)) {
    throw new CredentialValidationError('Enter a valid email address.');
  }
  return email;
}

export function isValidPasswordInput(password) {
  return typeof password === 'string' && Buffer.byteLength(password, 'utf8') <= 72 && Boolean(password.trim());
}
