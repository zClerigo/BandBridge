import { MongoClient } from 'mongodb';
import { mongoConfig } from './settings.js';

let clientPromise;

export async function dbConnection() {
  if (!clientPromise) {
    clientPromise = MongoClient.connect(mongoConfig.serverUrl).catch((error) => {
      clientPromise = undefined;
      throw error;
    });
  }

  const client = await clientPromise;
  return client.db(mongoConfig.database);
}

export async function closeConnection() {
  if (clientPromise) {
    const client = await clientPromise;
    await client.close();
    clientPromise = undefined;
  }
}
