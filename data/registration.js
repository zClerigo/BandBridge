import bcrypt from 'bcrypt';
import { users } from '../config/mongoCollections.js';

const emailCollation = { locale: 'en', strength: 2 };
const stateCodes = new Set(
  'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')
);

let emailIndex;

export class RegistrationValidationError extends Error {}

export class DuplicateEmailError extends Error {
  constructor() {
    super('An account already exists for that email address.');
  }
}

function requiredText(value, label, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maxLength) {
    throw new RegistrationValidationError(`${label} must be between 1 and ${maxLength} characters.`);
  }
  return text;
}

function normalizeEmail(value) {
  const email = requiredText(value, 'Email', 254).toLowerCase();
  const [local, domain, extra] = email.split('@');
  const validLocal = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
  const validDomain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (extra !== undefined || !domain || local.length > 64 || !validLocal.test(local) || !validDomain.test(domain)) {
    throw new RegistrationValidationError('Enter a valid email address.');
  }
  return email;
}

function validateRegistration(input) {
  const { firstName, lastName, email, password, confirmPassword, city, state } = input ?? {};
  const account = {
    firstName: requiredText(firstName, 'First name', 60),
    lastName: requiredText(lastName, 'Last name', 60),
    email: normalizeEmail(email),
    location: {
      city: requiredText(city, 'City', 100),
      state: requiredText(state, 'State', 2).toUpperCase()
    }
  };
  if (!stateCodes.has(account.location.state)) {
    throw new RegistrationValidationError('Enter a valid two-letter US state abbreviation.');
  }
  if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72 ||
      !password.trim() || [...password].length < 8) {
    throw new RegistrationValidationError('Password must contain at least 8 characters and fit within 72 bytes.');
  }
  if (password !== confirmPassword) {
    throw new RegistrationValidationError('Passwords must match exactly.');
  }
  return { account, password };
}

function ensureEmailIndex(collection) {
  emailIndex ??= collection.createIndex({ email: 1 }, {
    name: 'unique_user_email_ci',
    unique: true,
    collation: emailCollation,
    partialFilterExpression: { email: { $type: 'string' } }
  }).catch((error) => {
    emailIndex = undefined;
    throw error;
  });
  return emailIndex;
}

export async function createUser(input) {
  const { account, password } = validateRegistration(input);
  const collection = await users();
  await ensureEmailIndex(collection);

  const existing = await collection.findOne({ email: account.email }, {
    collation: emailCollation,
    projection: { _id: 1 }
  });
  if (existing) throw new DuplicateEmailError();

  const hashedPassword = await bcrypt.hash(password, 12);
  const now = new Date();
  const user = {
    ...account,
    musicianProfile: { instruments: [], genres: [], collaborationGoals: [], availability: [] },
    matchingPreferences: {
      preferredInstruments: [], preferredGenres: [], preferredSkillLevels: [], preferredCities: []
    },
    createdAt: now,
    updatedAt: now
  };

  try {
    const { insertedId } = await collection.insertOne({ ...user, hashedPassword });
    return { _id: insertedId.toString(), ...user };
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.email === 1) {
      throw new DuplicateEmailError();
    }
    throw error;
  }
}
