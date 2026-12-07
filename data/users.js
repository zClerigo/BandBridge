import { users } from '../config/mongoCollections.js';

const filterFields = {
  instrument: 'musicianProfile.instruments',
  genre: 'musicianProfile.genres',
  skillLevel: 'musicianProfile.skillLevel',
  city: 'location.city'
};

export function getAllMusicians() {
  return getMusiciansByFilters();
}

export async function getMusiciansByFilters(filters) {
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
    const musicians = await collection.find(query, {
      projection: {
        firstName: 1,
        lastName: 1,
        location: 1,
        'musicianProfile.instruments': 1,
        'musicianProfile.skillLevel': 1,
        'musicianProfile.genres': 1,
        'musicianProfile.bio': 1,
        'musicianProfile.collaborationGoals': 1
      }
    }).toArray();

    return musicians.map(({ _id, ...musician }) => ({
      _id: _id.toString(),
      ...musician
    }));
  } catch (error) {
    throw new Error('Unable to retrieve musicians from the users collection.', { cause: error });
  }
}
