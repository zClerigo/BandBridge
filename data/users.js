import { getCollection } from '../config/mongoCollections.js';
import { validateObjectId } from '../helpers.js';

const users = getCollection('users');

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Professional'];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export async function createUser(firstName, lastName, email, hashedPassword) {
  const now = new Date();
  const col = await users();
  const result = await col.insertOne({
    firstName: firstName,
    lastName: lastName,
    email: email.toLowerCase(),
    hashedPassword: hashedPassword,
    location: { city: '', state: '' },
    musicianProfile: {
      profilePicture: '',
      bio: '',
      instruments: [],
      skillLevel: '',
      genres: [],
      interests: [],
      equipment: [],
      availability: [],
      availabilityNotes: '',
      collaborationGoals: [],
      favorites: { albums: [], songs: [], artists: [] }
    },
    matchingPreferences: {
      preferredInstruments: [],
      preferredGenres: [],
      preferredSkillLevels: [],
      preferredCities: []
    },
    createdAt: now,
    updatedAt: now
  });
  return result.insertedId;
}

export async function getUserById(id) {
  const col = await users();
  const user = await col.findOne(
    { _id: validateObjectId(id, 'User id') },
    { projection: { hashedPassword: 0, email: 0 } }
  );
  if (!user) throw 'User not found.';
  return user;
}

export async function updateProfile(id, location, profile, matchingPreferences) {
  const col = await users();
  const result = await col.updateOne(
    { _id: validateObjectId(id, 'User id') },
    {
      $set: {
        location: location,
        musicianProfile: profile,
        matchingPreferences: matchingPreferences,
        updatedAt: new Date()
      }
    }
  );
  if (result.matchedCount === 0) throw 'User not found.';
}