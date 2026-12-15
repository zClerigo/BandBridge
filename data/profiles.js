import { getCollection } from '../config/mongoCollections.js';
import { validateObjectId } from '../helpers.js';

const users = getCollection('users');

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Professional'];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export async function getUserById(id) {
  const col = await users();
  const user = await col.findOne(
    { _id: validateObjectId(id, 'User id') },
    { projection: { firstName: 1, lastName: 1, location: 1, musicianProfile: 1, matchingPreferences: 1 } }
  );
  if (!user) throw 'User not found.';
  return user;
}

export async function updateProfile(id, city, state, profile, matchingPreferences) {
  const userId = validateObjectId(id, 'User id');
  const col = await users();
  const current = await col.findOne({ _id: userId }, { projection: { location: 1 } });
  if (!current) throw 'User not found.';
  const oldLocation = current.location || {};
  const update = {
    $set: {
      'location.city': city,
      'location.state': state,
      'musicianProfile.profilePicture': profile.profilePicture,
      'musicianProfile.bio': profile.bio,
      'musicianProfile.instruments': profile.instruments,
      'musicianProfile.skillLevel': profile.skillLevel,
      'musicianProfile.genres': profile.genres,
      'musicianProfile.interests': profile.interests,
      'musicianProfile.equipment': profile.equipment,
      'musicianProfile.availability': profile.availability,
      'musicianProfile.availabilityNotes': profile.availabilityNotes,
      'musicianProfile.collaborationGoals': profile.collaborationGoals,
      'musicianProfile.favorites': profile.favorites,
      matchingPreferences: matchingPreferences,
      updatedAt: new Date()
    }
  };
  if (oldLocation.city !== city || oldLocation.state !== state) {
    update.$unset = { 'location.latitude': '', 'location.longitude': '' };
  }
  const result = await col.updateOne({ _id: userId }, update);
  if (result.matchedCount === 0) throw 'User not found.';
}