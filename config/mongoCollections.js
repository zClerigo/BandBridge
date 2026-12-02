import { dbConnection } from './mongoConnection.js';

export function getCollection(name) {
  return async () => {
    const db = await dbConnection();
    return db.collection(name);
  };
}
