import bcrypt from 'bcrypt';
import { users } from '../config/mongoCollections.js';
import { CredentialValidationError, emailCollation, isValidPasswordInput, normalizeEmail } from './credentials.js';

// Use a cost-12 comparison even when an account has no usable hash.
const dummyHash = '$2b$12$iYIYQh.HohtVdF7HqCkLluaRJl62m9ajsoBJOqoPSYMmrpi2qezCq';

export { CredentialValidationError };

export async function authenticateUser(emailInput, password) {
  const email = normalizeEmail(emailInput);
  if (!isValidPasswordInput(password)) throw new CredentialValidationError('Invalid password input.');

  const collection = await users();
  const account = await collection.findOne({ email }, {
    collation: emailCollation,
    projection: { firstName: 1, lastName: 1, hashedPassword: 1 }
  });
  const hash = typeof account?.hashedPassword === 'string' && account.hashedPassword;
  const matches = await bcrypt.compare(password, hash || dummyHash);
  if (!hash || !matches) return null;

  return {
    id: account._id.toString(),
    email,
    firstName: typeof account.firstName === 'string' ? account.firstName : '',
    lastName: typeof account.lastName === 'string' ? account.lastName : ''
  };
}
