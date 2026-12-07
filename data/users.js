import { users } from '../config/mongoCollections.js';

export async function getAllMusicians() {
  try {
    const collection = await users();
    const musicians = await collection.find({}, {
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
