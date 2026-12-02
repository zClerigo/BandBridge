import { closeConnection, dbConnection } from './config/mongoConnection.js';

try {
  const db = await dbConnection();

  // Add seed data here when the project has collections to populate.
  console.log(`Connected to ${db.databaseName}.`);
} catch (error) {
  console.error('Unable to run the seed script:', error);
  process.exitCode = 1;
} finally {
  await closeConnection();
}
