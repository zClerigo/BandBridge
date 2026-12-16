import { closeConnection, dbConnection } from './config/mongoConnection.js';
import { mongoConfig } from './config/settings.js';
import { emailCollation } from './data/credentials.js';
import { password } from './seed/catalog.js';
import { buildSeedData } from './seed/fixtures.js';

const collections = ['users', 'bands', 'messages', 'posts', 'collaborationRequests',
  'jamSessions', 'notifications', 'reports', 'teachers'];

async function ensureIndexes(db) {
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, {
      name: 'unique_user_email_ci', unique: true, collation: emailCollation,
      partialFilterExpression: { email: { $type: 'string' } }
    }),
    db.collection('collaborationRequests').createIndex({ senderId: 1, recipientId: 1, bandId: 1, collaborationType: 1 }, {
      name: 'unique_active_collaboration_request', unique: true,
      partialFilterExpression: { status: { $in: ['pending', 'needs_info'] } }
    }),
    db.collection('reports').createIndex({ reporterId: 1, contentType: 1, reportedUserId: 1, reportedContentId: 1 }, {
      name: 'unique_pending_report_target', unique: true, partialFilterExpression: { status: 'pending' }
    }),
    db.collection('teachers').createIndex({ userId: 1 }, { name: 'unique_teacher_user', unique: true })
  ]);
}

async function populatedCollections(db) {
  const checks = await Promise.all(collections.map(async (name) =>
    (await db.collection(name).findOne({}, { projection: { _id: 1 } })) ? name : null));
  return checks.filter(Boolean);
}

async function insertFixtures(db, fixtures) {
  const attempted = [];
  try {
    for (const name of collections) {
      attempted.push(name);
      await db.collection(name).insertMany(fixtures[name]);
    }
  } catch (error) {
    const cleanup = await Promise.allSettled(attempted.map((name) =>
      db.collection(name).deleteMany({ _id: { $in: fixtures[name].map(({ _id }) => _id) } })));
    if (cleanup.some(({ status }) => status === 'rejected')) {
      throw new Error('Insertion and cleanup failed. Inspect the database before retrying.', { cause: error });
    }
    throw error;
  }
}

async function seed() {
  const args = process.argv.slice(2);
  const reset = args.length === 1 && args[0] === '--reset';
  if (args.length && !reset) throw new Error('Usage: npm run seed [-- --reset]');
  if (mongoConfig.database !== 'BandBridge') throw new Error('The seed command requires the BandBridge database.');
  const appUrl = new URL(process.env.BANDBRIDGE_SEED_ORIGIN ?? 'http://localhost:3000');
  if (!['http:', 'https:'].includes(appUrl.protocol) || appUrl.username || appUrl.password) {
    throw new Error('BANDBRIDGE_SEED_ORIGIN must be an HTTP or HTTPS application origin.');
  }

  const db = await dbConnection();
  if (db.databaseName !== 'BandBridge') throw new Error('Connected database does not match BandBridge.');
  await db.command({ ping: 1 });

  const rejectPopulated = (populated) => {
    if (populated.length && !reset) {
      throw new Error(`BandBridge already contains data in ${populated.join(', ')}. No data was changed. To replace that data, run npm run seed -- --reset.`);
    }
  };
  rejectPopulated(await populatedCollections(db));
  const fixtures = await buildSeedData(new Date(), appUrl.origin);
  const populated = await populatedCollections(db);
  rejectPopulated(populated);
  if (populated.length) {
    console.warn(`Reset confirmed. Replacing existing BandBridge data in: ${populated.join(', ')}.`);
    for (const name of [...collections].reverse()) {
      if (populated.includes(name)) await db.collection(name).deleteMany({});
    }
  }
  await ensureIndexes(db);
  await insertFixtures(db, fixtures);

  console.log('Seeded BandBridge demonstration data.');
  for (const name of collections) console.log(`  ${name}: ${fixtures[name].length}`);
  console.log(`  Post comments: ${fixtures.posts.reduce((count, { comments }) => count + comments.length, 0)}`);
  console.log(`Primary account: ${fixtures.users[0].email}`);
  console.log(`Secondary account: ${fixtures.users[1].email}`);
  console.log(`Demonstration password for all seed accounts: ${password}`);
}

try {
  await seed();
} catch (error) {
  console.error('Unable to seed BandBridge.', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  try {
    await closeConnection();
  } catch (error) {
    console.error('Unable to close the seed database connection.', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
