import { dbConnection } from './mongoConnection.js';

export function getCollection(name) {
  return async () => {
    const db = await dbConnection();
    return db.collection(name);
  };
}

export const users = getCollection('users');
export const messages = getCollection('messages');
export const reports = getCollection('reports');
