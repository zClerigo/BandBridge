import { getCollection, users } from '../config/mongoCollections.js';
import { validateObjectId } from '../helpers.js';
import {
  availabilityByDay, availabilityTimePoints, bandAndProjectPoints, groupRequiredRoles,
  normalizeMatchValue, normalizeMatchValues, proximityPoints
} from './matching.js';

const bands = getCollection('bands');
const collaborationRequests = getCollection('collaborationRequests');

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

async function getActiveRequirements(currentUserId) {
  if (!currentUserId) return new Map();
  const userId = validateObjectId(currentUserId, 'User ID');
  const bandCollection = await bands();
  const memberBands = await bandCollection.find(
    { 'members.userId': userId },
    { projection: { openPositions: 1 } }
  ).toArray();
  const requestCollection = await collaborationRequests();
  const openRequests = await requestCollection.find({
    senderId: userId,
    status: { $in: ['pending', 'needs_info'] },
    $or: [{ bandId: null }, { bandId: { $in: memberBands.map(({ _id }) => _id) } }]
  }, { projection: { _id: 0, roleNeeded: 1 } }).toArray();

  const openPositions = memberBands.flatMap(({ openPositions }) =>
    Array.isArray(openPositions) ? openPositions.filter((position) => position?.status === 'open') : []);
  return groupRequiredRoles([...openPositions, ...openRequests.map(({ roleNeeded }) => roleNeeded)]);
}

// Per distinct preferred instrument or genre: +3. Preferred skill level and
// preferred city: +2 each. Each shared goal: +2. Each shared day: +1, plus +2
// for at least 30 total shared minutes that day. Haversine tiers (inclusive)
// at 10/25/50 miles award 5/3/1; missing or invalid coordinates award zero.
// Each distinct instrument needed by a member band's open position or the
// user's pending/needs_info outgoing request adds +3, plus +2 for a required
// skill match on that instrument. Band-linked requests require current membership.
// Compare normalized text, exclude self, and break score ties by ID.
export async function getRecommendedMusicians(currentUser, filters = {}) {
  const preferences = currentUser?.matchingPreferences;
  const profile = currentUser?.musicianProfile;
  const instruments = validateMatchValues(preferences?.preferredInstruments, 'matchingPreferences.preferredInstruments');
  const genres = validateMatchValues(preferences?.preferredGenres, 'matchingPreferences.preferredGenres');
  const skillLevels = validateMatchValues(preferences?.preferredSkillLevels, 'matchingPreferences.preferredSkillLevels');
  const cities = validateMatchValues(preferences?.preferredCities, 'matchingPreferences.preferredCities');
  const goals = validateMatchValues(profile?.collaborationGoals, 'musicianProfile.collaborationGoals');
  const availability = profile?.availability;
  const days = normalizeMatchValues(Array.isArray(availability) ? availability.map((slot) => slot?.day) : []);
  const currentAvailability = availabilityByDay(availability);
  const currentUserId = currentUser._id?.toString().toLowerCase();
  const [musicians, requirements] = await Promise.all([
    findMusicians(filters, {
      ...musicianProjection,
      'musicianProfile.availability.day': 1,
      'musicianProfile.availability.startTime': 1,
      'musicianProfile.availability.endTime': 1
    }),
    getActiveRequirements(currentUserId)
  ]);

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
        availabilityDays: countMatches(days, candidateDays),
        proximity: proximityPoints(currentUser.location, musician.location),
        availabilityTimes: availabilityTimePoints(currentAvailability, availability),
        bandAndProjectNeeds: bandAndProjectPoints(requirements, musicianProfile)
      };
      const compatibilityScore = Object.values(compatibilityBreakdown).reduce((total, points) => total + points, 0);

      return { ...musician, musicianProfile, compatibilityScore, compatibilityBreakdown };
    })
    .sort((left, right) => right.compatibilityScore - left.compatibilityScore || left._id.localeCompare(right._id));
}
