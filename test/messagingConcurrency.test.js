import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { after, before, test } from 'node:test';
import { Collection, ObjectId } from 'mongodb';
import { dbConnection, closeConnection } from '../config/mongoConnection.js';
import { mongoConfig } from '../config/settings.js';
import { getConversation, sendMessage } from '../data/messages.js';
import { blockUser, isBlockedBetween, unblockUser } from '../data/userSafety.js';

const originalDatabase = mongoConfig.database;
const databaseName = `BandBridgeMessagingConcurrency_${randomUUID().replaceAll('-', '')}`;
let db;

before(async () => {
  mongoConfig.database = databaseName;
  db = await dbConnection();
  assert.equal(db.databaseName, databaseName);
});

after(async () => {
  try {
    if (db?.databaseName === databaseName) await db.dropDatabase();
  } finally {
    await closeConnection();
    mongoConfig.database = originalDatabase;
  }
});

async function createUsers(count = 2) {
  const users = Array.from({ length: count }, () => ({ _id: new ObjectId() }));
  await db.collection('users').insertMany(users);
  return users.map(({ _id }) => _id.toHexString());
}

// Pause at the driver write boundary, after any application checks have run.
function pauseWrite(t, method, collection, matches, failure) {
  const original = Collection.prototype[method];
  const entered = Promise.withResolvers();
  const resume = Promise.withResolvers();
  t.mock.method(Collection.prototype, method, async function (...args) {
    if (this.dbName === databaseName && this.collectionName === collection && matches(...args)) {
      entered.resolve();
      await resume.promise;
      if (failure) throw failure;
    }
    return original.apply(this, args);
  });
  return { entered: entered.promise, resume: resume.resolve };
}

function watchPairReads(t, firstId, secondId) {
  const original = Collection.prototype.find;
  let reads = 0;
  t.mock.method(Collection.prototype, 'find', function (query, ...args) {
    const ids = query?._id?.$in;
    if (this.dbName === databaseName && this.collectionName === 'users' && ids?.length === 2 &&
        ids.some((id) => id.equals(firstId)) && ids.some((id) => id.equals(secondId))) reads++;
    return original.call(this, query, ...args);
  });
  return () => reads;
}

test('a send paused before insert finishes before a concurrent block, then queued sends are denied', { timeout: 15000 }, async (t) => {
  const [a, b, c] = await createUsers(3);
  const reads = watchPairReads(t, a, b);
  const gate = pauseWrite(t, 'insertOne', 'messages', (message) => message.content === 'In flight');
  const send = sendMessage(a, b, 'In flight');
  await gate.entered;
  const readCount = reads();
  const block = blockUser(b, a.toUpperCase());
  const queued = assert.rejects(sendMessage(a, b, 'Queued behind block'), { status: 403 });
  const completed = Promise.all([send, block, queued]);
  completed.catch(() => {});

  try {
    await setImmediate();
    assert.equal(reads(), readCount, 'Same-pair operations must wait before reaching MongoDB');
    const unrelated = await sendMessage(a, c, 'An independent conversation');
    assert.equal(unrelated.recipientId, c);
  } finally {
    gate.resume();
    await completed;
  }

  await assert.rejects(sendMessage(b, a, 'Reverse direction'), { status: 403 });
  const history = await getConversation(b, a);
  assert.equal(history.canSend, false);
  assert.deepEqual(history.messages.map((message) => message.content), ['In flight']);
});

test('a send queued during an unblock waits for the final block to be removed', { timeout: 15000 }, async (t) => {
  const [a, b] = await createUsers();
  await Promise.all([blockUser(a, b), blockUser(b, a)]);
  await assert.rejects(sendMessage(b, a, 'Mutually blocked'), { status: 403 });
  await unblockUser(a, b);
  assert.equal(await isBlockedBetween(a, b), true);
  await assert.rejects(sendMessage(a, b, 'Still blocked'), { status: 403 });

  const reads = watchPairReads(t, a, b);
  const gate = pauseWrite(t, 'updateOne', 'users', (_query, update) => Boolean(update.$pull?.blockedUsers));
  const unblock = unblockUser(b, a);
  await gate.entered;
  const readCount = reads();
  const send = sendMessage(a, b, 'After the unblock');
  const completed = Promise.all([unblock, send]);
  completed.catch(() => {});
  try {
    await setImmediate();
    assert.equal(reads(), readCount);
  } finally {
    gate.resume();
    await completed;
  }

  assert.equal(await isBlockedBetween(a, b), false);
  const history = await getConversation(a, b);
  assert.equal(history.canSend, true);
  assert.deepEqual(history.messages.map((message) => message.content), ['After the unblock']);
});

test('concurrent sends keep their queue order in both directions', { timeout: 15000 }, async () => {
  const [a, b] = await createUsers();
  const writes = await Promise.all([
    sendMessage(a, b, 'First'), sendMessage(b, a, 'Second'), sendMessage(a, b, 'Third')
  ]);
  const history = await getConversation(a, b);
  assert.deepEqual(history.messages.map((message) => message.id), writes.map((message) => message.id));
});

test('a failed message insert releases the queued block', { timeout: 15000 }, async (t) => {
  const [a, b] = await createUsers();
  const failure = new Error('Simulated MongoDB insert failure');
  const gate = pauseWrite(t, 'insertOne', 'messages', (message) => message.content === 'Fail insert', failure);
  const send = assert.rejects(sendMessage(a, b, 'Fail insert'), failure);
  send.catch(() => {});
  await gate.entered;
  const block = blockUser(b, a);
  gate.resume();
  await Promise.all([send, block]);
  await assert.rejects(sendMessage(a, b, 'Blocked after failure'), { status: 403 });
  assert.deepEqual((await getConversation(a, b)).messages, []);
});

test('a failed block update releases the queued send', { timeout: 15000 }, async (t) => {
  const [a, b] = await createUsers();
  const failure = new Error('Simulated MongoDB update failure');
  const gate = pauseWrite(t, 'updateOne', 'users', (_query, update) => Boolean(update.$addToSet?.blockedUsers), failure);
  const block = assert.rejects(blockUser(b, a), failure);
  block.catch(() => {});
  await gate.entered;
  const send = sendMessage(a, b, 'Still allowed');
  gate.resume();
  await Promise.all([block, send]);
  assert.equal(await isBlockedBetween(a, b), false);
  assert.equal((await getConversation(a, b)).messages[0].content, 'Still allowed');
});
