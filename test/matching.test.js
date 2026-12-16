import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { ObjectId } from 'mongodb';
import { closeConnection, dbConnection } from '../config/mongoConnection.js';
import { mongoConfig } from '../config/settings.js';
import { availabilityByDay, availabilityTimePoints, proximityPoints } from '../data/matching.js';
import { getRecommendedMusicians } from '../data/users.js';

test('proximity tiers are inclusive and tolerate unavailable coordinates', () => {
  const origin = { latitude: 0, longitude: 0 };
  const east = (miles) => ({ latitude: 0, longitude: miles / 3958.7613 * 180 / Math.PI });
  for (const [miles, points] of [[0, 5], [9, 5], [10, 5], [10.001, 3], [25, 3], [25.001, 1], [50, 1], [50.001, 0], [3000, 0]]) {
    assert.equal(proximityPoints(origin, east(miles)), points, `${miles} miles`);
  }
  assert.equal(proximityPoints({ latitude: 0, longitude: 179.99 }, { latitude: 0, longitude: -179.99 }), 5);
  for (const invalid of [undefined, {}, { latitude: 91, longitude: 0 }, { latitude: 0, longitude: 181 },
    { latitude: '0', longitude: 0 }, { latitude: 0, longitude: Infinity }]) {
    assert.equal(proximityPoints(invalid, origin), 0);
    assert.equal(proximityPoints(origin, invalid), 0);
  }
});

const slot = (startTime, endTime, day = 'Monday') => ({ day, startTime, endTime });

test('availability awards points for at least 30 unique shared minutes on the same day', () => {
  const current = availabilityByDay([slot('09:00', '10:00'), slot('13:00', '14:00', 'Tuesday')]);
  const cases = [
    ['complete', [slot('09:00', '10:00')], 2],
    ['partial at inclusive threshold', [slot('09:30', '10:30', ' monday ')], 2],
    ['under threshold', [slot('09:31', '11:00')], 0],
    ['adjacent', [slot('10:00', '11:00')], 0],
    ['disjoint', [slot('11:00', '12:00')], 0],
    ['different day', [slot('09:00', '10:00', 'Sunday')], 0],
    ['overlapping slots counted once', [slot('08:00', '09:20'), slot('09:04', '09:22')], 0],
    ['duplicate slots counted once', [slot('09:40', '10:00'), slot('09:40', '10:00')], 0],
    ['separate shared ranges add up per day', [slot('09:00', '09:15'), slot('09:45', '10:00')], 2],
    ['multiple days', [slot('09:00', '10:00'), slot('13:00', '14:00', 'Tuesday')], 4],
    ['invalid', [null, slot('29:00', '30:00'), slot('09:99', '10:00'), slot('09:00', '10:00', 'Tomorrow')], 0],
    ['missing', undefined, 0]
  ];
  for (const [label, candidate, points] of cases) {
    assert.equal(availabilityTimePoints(current, candidate), points, label);
  }
  const duplicatedViewer = availabilityByDay([slot('09:00', '09:20'), slot('09:00', '09:20')]);
  assert.equal(availabilityTimePoints(duplicatedViewer, [slot('09:00', '09:20')]), 0);
  assert.equal(availabilityTimePoints(availabilityByDay(undefined), [slot('09:00', '10:00')]), 0);
});

test('recommendations rank safe, filtered results using current authorized requirements', async () => {
  const originalDatabase = mongoConfig.database;
  const databaseName = `BandBridgeMatching_${randomUUID().replaceAll('-', '')}`;
  mongoConfig.database = databaseName;
  let db;
  try {
    db = await dbConnection();
    assert.equal(db.databaseName, databaseName);
    const viewer = {
      _id: new ObjectId(),
      location: { city: 'Hoboken', latitude: 40.74, longitude: -74.03 },
      musicianProfile: { collaborationGoals: ['Record'], availability: [slot('09:00', '10:00')] },
      matchingPreferences: {
        preferredInstruments: [' Guitar ', 'GUITAR'], preferredGenres: ['Jazz'],
        preferredSkillLevels: ['professional'], preferredCities: ['HOBOKEN']
      }
    };
    const candidate = (firstName, instruments, skillLevel = 'Professional', extra = {}) => ({
      _id: new ObjectId(),
      firstName,
      hashedPassword: 'private',
      matchingPreferences: { preferredCities: ['private'] },
      musicianProfile: { instruments, skillLevel },
      ...extra
    });
    const best = candidate('Best', [], 'Professional', {
      location: viewer.location,
      musicianProfile: {
        instruments: ['Guitar', 'guitar'], genres: ['Jazz', 'JAZZ'], skillLevel: 'Professional',
        collaborationGoals: ['record', 'RECORD'], availability: [slot('09:15', '10:00')]
      }
    });
    const instrumentOnly = candidate('Instrument Only', ['Guitar'], 'Beginner');
    const project = candidate('Project', ['Drums']);
    const secondProject = candidate('Follow-up', ['Piano']);
    const unauthorized = candidate('Excluded Needs', ['Bass', 'Violin', 'Trombone', 'Saxophone', 'Cello']);
    const tieA = candidate('Tie A', ['Flute'], 'Intermediate');
    const tieB = candidate('Tie B', ['Flute'], 'Intermediate');
    await db.collection('users').insertMany([viewer, best, instrumentOnly, project, secondProject, unauthorized, tieB, tieA]);
    const role = (instrument, skillLevel = 'Professional') => ({ instrument, skillLevel });
    const position = (instrument, status = 'open', skillLevel) => ({ ...role(instrument, skillLevel), status });
    const band = {
      _id: new ObjectId(), members: [{ userId: viewer._id }],
      openPositions: [position('guitar'), position(' GUiTAR ', 'open', 'Intermediate'), position('Bass', 'filled')]
    };
    const otherBand = { _id: new ObjectId(), members: [{ userId: tieA._id }], openPositions: [position('Violin')] };
    await db.collection('bands').insertMany([band, otherBand]);
    const request = (senderId, recipientId, instrument, status, bandId = null) => ({
      senderId, recipientId, roleNeeded: role(instrument), status, bandId, privateMessage: 'private'
    });
    await db.collection('collaborationRequests').insertMany([
      request(viewer._id, project._id, 'Drums', 'pending'),
      request(viewer._id, instrumentOnly._id, 'guitar', 'pending', band._id),
      request(viewer._id, secondProject._id, 'piano', 'needs_info', band._id),
      request(tieA._id, viewer._id, 'Trombone', 'pending'),
      request(viewer._id, unauthorized._id, 'Saxophone', 'pending', otherBand._id),
      request(viewer._id, unauthorized._id, 'Cello', 'accepted'),
      request(viewer._id, unauthorized._id, 'Bass', 'declined')
    ]);
    const recommendations = await getRecommendedMusicians(viewer);
    const byName = Object.fromEntries(recommendations.map((result) => [result.firstName, result]));
    assert.equal(recommendations[0]._id, best._id.toHexString());
    assert.equal(recommendations.some(({ _id }) => _id === viewer._id.toHexString()), false);
    assert.deepEqual(recommendations.filter(({ firstName }) => firstName.startsWith('Tie')).map(({ firstName }) => firstName), ['Tie A', 'Tie B']);
    assert.deepEqual(byName.Best.compatibilityBreakdown, {
      instruments: 3, genres: 3, skillLevel: 2, city: 2, collaborationGoals: 2, availabilityDays: 1,
      proximity: 5, availabilityTimes: 2, bandAndProjectNeeds: 5
    });
    assert.equal(byName.Best.compatibilityScore, 25);
    assert.equal(byName['Instrument Only'].compatibilityBreakdown.bandAndProjectNeeds, 3);
    assert.equal(byName.Project.compatibilityBreakdown.bandAndProjectNeeds, 5);
    assert.equal(byName['Follow-up'].compatibilityBreakdown.bandAndProjectNeeds, 5);
    assert.equal(byName['Excluded Needs'].compatibilityBreakdown.bandAndProjectNeeds, 0);
    assert.equal(JSON.stringify(recommendations).includes('private'), false);
    assert.equal(JSON.stringify(recommendations).includes('09:15'), false);
    assert.deepEqual((await getRecommendedMusicians(viewer, {
      instrument: ' gUiTaR ', genre: 'jazz', city: 'Hoboken', skillLevel: 'professional'
    })).map(({ firstName }) => firstName), ['Best']);

    await db.collection('bands').updateOne({ _id: band._id }, {
      $set: { openPositions: [position('guitar', 'filled'), position('Bass')] }
    });
    await db.collection('collaborationRequests').updateMany({ 'roleNeeded.instrument': { $in: ['guitar', 'Drums'] } },
      { $set: { status: 'accepted' } });
    const updated = await getRecommendedMusicians({
      ...viewer, matchingPreferences: { ...viewer.matchingPreferences, preferredInstruments: ['Bass'] }
    });
    const updatedByName = Object.fromEntries(updated.map((result) => [result.firstName, result.compatibilityBreakdown]));
    assert.equal(updatedByName.Best.instruments, 0);
    assert.equal(updatedByName.Best.bandAndProjectNeeds, 0);
    assert.equal(updatedByName.Project.bandAndProjectNeeds, 0);
    assert.equal(updatedByName['Excluded Needs'].bandAndProjectNeeds, 5);

    const noNeeds = await getRecommendedMusicians({
      ...viewer, _id: tieB._id, musicianProfile: { collaborationGoals: [] }
    });
    assert.ok(noNeeds.every(({ compatibilityBreakdown }) => compatibilityBreakdown.bandAndProjectNeeds === 0));
  } finally {
    try {
      if (db?.databaseName === databaseName) await db.dropDatabase();
    } finally {
      await closeConnection();
      mongoConfig.database = originalDatabase;
    }
  }
});
