import { users } from '../config/mongoCollections.js';

const filterFields = {
  instrument: 'musicianProfile.instruments',
  genre: 'musicianProfile.genres',
  skillLevel: 'musicianProfile.skillLevel',
  city: 'location.city'
};

const musicianProjection = {
  firstName: 1,
  lastName: 1,
  'location.city': 1,
  'location.state': 1,
  'location.latitude': 1,
  'location.longitude': 1,
  'musicianProfile.instruments': 1,
  'musicianProfile.skillLevel': 1,
  'musicianProfile.genres': 1,
  'musicianProfile.bio': 1,
  'musicianProfile.collaborationGoals': 1
};

function normalizeMatchValue(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function normalizeMatchValues(values) {
  return new Set(Array.isArray(values) ? values.map(normalizeMatchValue).filter(Boolean) : []);
}

function validateMatchValues(values, field) {
  if (!Array.isArray(values) || !values.every(normalizeMatchValue)) {
    throw new TypeError(`currentUser.${field} must be an array of non-empty strings.`);
  }

  return normalizeMatchValues(values);
}

function countMatches(preferences, values) {
  return [...normalizeMatchValues(values)].filter((value) => preferences.has(value)).length;
}

export function getAllMusicians() {
  return getMusiciansByFilters();
}

export function getMusiciansByFilters(filters) {
  return findMusicians(filters);
}

async function findMusicians(filters, projection = musicianProjection) {
  const query = {};
  for (const [filter, field] of Object.entries(filterFields)) {
    const input = filters?.[filter];
    const value = typeof input === 'string' ? input.trim() : '';
    if (!value) continue;

    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\0', '\\x00');
    query[field] = { $regex: `^${escaped}$`, $options: 'i' };
  }

  try {
    const collection = await users();
    const musicians = await collection.find(query, { projection }).toArray();

    return musicians.map(({ _id, ...musician }) => ({
      _id: _id.toString(),
      ...musician
    }));
  } catch (error) {
    throw new Error('Unable to retrieve musicians from the users collection.', { cause: error });
  }
}

// Award 3 points per distinct preferred instrument or genre, 2 each for a
// preferred skill level or city, 2 per shared goal, and 1 per shared day.
// Comparisons ignore case and surrounding whitespace; duplicates count once.
// Exclude the current user's ID when available and break score ties by ID.
export async function getRecommendedMusicians(currentUser, filters = {}) {
  const preferences = currentUser?.matchingPreferences;
  const profile = currentUser?.musicianProfile;
  const instruments = validateMatchValues(preferences?.preferredInstruments, 'matchingPreferences.preferredInstruments');
  const genres = validateMatchValues(preferences?.preferredGenres, 'matchingPreferences.preferredGenres');
  const skillLevels = validateMatchValues(preferences?.preferredSkillLevels, 'matchingPreferences.preferredSkillLevels');
  const cities = validateMatchValues(preferences?.preferredCities, 'matchingPreferences.preferredCities');
  const goals = validateMatchValues(profile?.collaborationGoals, 'musicianProfile.collaborationGoals');
  if (!Array.isArray(profile.availability)) {
    throw new TypeError('currentUser.musicianProfile.availability must be an array of entries with a day.');
  }
  const days = validateMatchValues(profile.availability.map((slot) => slot?.day), 'musicianProfile.availability days');

  const currentUserId = currentUser._id?.toString();
  const musicians = await findMusicians(filters, {
    ...musicianProjection,
    'musicianProfile.availability.day': 1
  });

  return musicians
    .filter((musician) => musician._id !== currentUserId)
    .map((musician) => {
      const { availability, ...musicianProfile } = musician.musicianProfile ?? {};
      const candidateDays = Array.isArray(availability) ? availability.map((slot) => slot?.day) : [];
      const compatibilityBreakdown = {
        instruments: 3 * countMatches(instruments, musicianProfile.instruments),
        genres: 3 * countMatches(genres, musicianProfile.genres),
        skillLevel: skillLevels.has(normalizeMatchValue(musicianProfile.skillLevel)) ? 2 : 0,
        city: cities.has(normalizeMatchValue(musician.location?.city)) ? 2 : 0,
        collaborationGoals: 2 * countMatches(goals, musicianProfile.collaborationGoals),
        availabilityDays: countMatches(days, candidateDays)
      };
      const compatibilityScore = Object.values(compatibilityBreakdown).reduce((total, points) => total + points, 0);

      return { ...musician, musicianProfile, compatibilityScore, compatibilityBreakdown };
    })
    .sort((left, right) => right.compatibilityScore - left.compatibilityScore || left._id.localeCompare(right._id));
}
