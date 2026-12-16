import { ObjectId } from 'mongodb';
import { getCollection, users } from '../config/mongoCollections.js';
import { isUsStateCode } from '../helpers.js';
import { emailCollation, normalizeEmail, CredentialValidationError } from './credentials.js';
import { runForContactPair } from './contactPairQueue.js';
import { isBlockedBetween } from './userSafety.js';

const jamSessions = getCollection('jamSessions');
const bands = getCollection('bands');
const collaborationRequests = getCollection('collaborationRequests');

export const SESSION_TYPES = ['Jam Session', 'Rehearsal'];
export const RSVP_STATUSES = ['going', 'maybe', 'declined'];

function checkId(id, name) {
  if (id instanceof ObjectId) return id;
  if (typeof id !== 'string') throw `${name} must be a string.`;
  id = id.trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) throw `${name} is not a valid id.`;
  return new ObjectId(id);
}

function checkOptionalId(id, name) {
  if (id === undefined || id === null) return null;
  if (typeof id === 'string' && id.trim() === '') return null;
  return checkId(id, name);
}

function checkText(value, name, maxLength, required) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw `${name} must be text.`;
  value = value.trim();
  if (required && value === '') throw `${name} is required.`;
  if (value.length > maxLength) throw `${name} must be ${maxLength} characters or fewer.`;
  return value;
}

function checkDate(value) {
  value = checkText(value, 'Date', 10, true);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw 'Date must look like YYYY-MM-DD.';
  const parts = value.split('-');
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (d.getFullYear() !== Number(parts[0]) || d.getMonth() !== Number(parts[1]) - 1 || d.getDate() !== Number(parts[2])) {
    throw 'Date is not a real date.';
  }
  return value;
}

function checkTime(value, name) {
  value = checkText(value, name, 5, true);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw `${name} must look like HH:MM.`;
  return value;
}

export function checkSessionInput(input) {
  const title = checkText(input.title, 'Title', 100, true);
  const sessionType = checkText(input.sessionType, 'Session type', 20, true);
  if (!SESSION_TYPES.includes(sessionType)) throw 'Session type must be Jam Session or Rehearsal.';
  const date = checkDate(input.date);
  const startTime = checkTime(input.startTime, 'Start time');
  const endTime = checkTime(input.endTime, 'End time');
  if (startTime >= endTime) throw 'End time must be after start time.';
  const state = checkText(input.state, 'State', 2, true).toUpperCase();
  if (!isUsStateCode(state)) throw 'Enter a valid two-letter US state abbreviation.';
  return {
    title: title,
    sessionType: sessionType,
    date: date,
    startTime: startTime,
    endTime: endTime,
    venueName: checkText(input.venueName, 'Venue name', 100, true),
    location: {
      city: checkText(input.city, 'City', 100, true),
      state: state
    },
    description: checkText(input.description, 'Description', 1000, false),
    bandId: checkOptionalId(input.bandId, 'Band id'),
    collaborationRequestId: checkOptionalId(input.collaborationRequestId, 'Collaboration request id')
  };
}

async function checkBandAccess(bandId, hostId) {
  if (!bandId) return;
  const col = await bands();
  const band = await col.findOne({ _id: bandId }, { projection: { createdBy: 1, members: 1 } });
  if (!band) throw 'Band not found.';
  let allowed = band.createdBy !== undefined && band.createdBy !== null && band.createdBy.toString() === hostId.toString();
  const members = Array.isArray(band.members) ? band.members : [];
  for (let i = 0; i < members.length && !allowed; i++) {
    if (members[i] && members[i].userId && members[i].userId.toString() === hostId.toString()) allowed = true;
  }
  if (!allowed) throw 'You can only link a band you belong to.';
}

async function checkRequestAccess(requestId, hostId) {
  if (!requestId) return;
  const col = await collaborationRequests();
  const request = await col.findOne({ _id: requestId }, { projection: { senderId: 1, recipientId: 1, status: 1 } });
  if (!request) throw 'Collaboration request not found.';
  const isSender = request.senderId && request.senderId.toString() === hostId.toString();
  const isRecipient = request.recipientId && request.recipientId.toString() === hostId.toString();
  if (!isSender && !isRecipient) throw 'You can only link a collaboration request you are part of.';
  if (request.status !== 'accepted') throw 'Only accepted collaboration requests can be linked.';
}

function isHost(session, userId) {
  return session.hostId.toString() === userId.toString();
}

function findAttendee(session, userId) {
  for (let i = 0; i < session.attendees.length; i++) {
    if (session.attendees[i].userId.toString() === userId.toString()) return session.attendees[i];
  }
  return null;
}

async function explainMissedUpdate(sessionId, hostId, notHostMessage, notInvitedMessage) {
  const col = await jamSessions();
  const session = await col.findOne({ _id: sessionId });
  if (!session) throw 'Session not found.';
  if (hostId && !isHost(session, hostId)) throw notHostMessage;
  throw notInvitedMessage;
}

export async function createSession(hostId, input) {
  hostId = checkId(hostId, 'Host id');
  const clean = checkSessionInput(input);
  await checkBandAccess(clean.bandId, hostId);
  await checkRequestAccess(clean.collaborationRequestId, hostId);
  const now = new Date();
  clean.hostId = hostId;
  clean.attendees = [];
  clean.createdAt = now;
  clean.updatedAt = now;
  const col = await jamSessions();
  const result = await col.insertOne(clean);
  return result.insertedId;
}

export async function getSessionById(sessionId, { allowMissing = false } = {}) {
  sessionId = checkId(sessionId, 'Session id');
  const col = await jamSessions();
  const session = await col.findOne({ _id: sessionId });
  if (!session && !allowMissing) throw 'Session not found.';
  return session;
}

export async function getSessionForUser(sessionId, userId, { allowMissing = false } = {}) {
  const session = await getSessionById(sessionId, { allowMissing });
  if (!session) return null;
  if (!isHost(session, userId) && !findAttendee(session, userId)) {
    if (allowMissing) return null;
    throw 'You are not part of this session.';
  }
  return session;
}

export async function getSessionsForUser(userId) {
  userId = checkId(userId, 'User id');
  const col = await jamSessions();
  return await col
    .find({ $or: [{ hostId: userId }, { 'attendees.userId': userId }] })
    .sort({ date: 1, startTime: 1 })
    .toArray();
}

export async function getNames(session) {
  const ids = [session.hostId];
  for (let i = 0; i < session.attendees.length; i++) ids.push(session.attendees[i].userId);
  const col = await users();
  const found = await col.find({ _id: { $in: ids } }, { projection: { firstName: 1, lastName: 1 } }).toArray();
  const names = {};
  for (let i = 0; i < found.length; i++) {
    names[found[i]._id.toString()] = found[i].firstName + ' ' + found[i].lastName;
  }
  return names;
}

export async function inviteByEmail(sessionId, hostId, email) {
  sessionId = checkId(sessionId, 'Session id');
  hostId = checkId(hostId, 'Host id');
  const session = await getSessionById(sessionId);
  if (!isHost(session, hostId)) throw 'Only the host can invite people.';

  try {
    email = normalizeEmail(email);
  } catch (e) {
    if (e instanceof CredentialValidationError) throw 'Enter a valid email address.';
    throw e;
  }

  const userCol = await users();
  const invitee = await userCol.findOne({ email: email }, { collation: emailCollation, projection: { _id: 1 } });
  if (!invitee) throw 'No BandBridge user has that email.';
  if (invitee._id.equals(hostId)) throw 'You are the host, so you are already in this session.';

  await runForContactPair(hostId, invitee._id, async () => {
    if (await isBlockedBetween(hostId.toHexString(), invitee._id.toHexString())) {
      throw 'You cannot invite this user.';
    }
    const col = await jamSessions();
    const result = await col.updateOne(
      { _id: sessionId, hostId: hostId, 'attendees.userId': { $ne: invitee._id } },
      {
        $push: { attendees: { userId: invitee._id, rsvpStatus: 'pending', attended: null } },
        $set: { updatedAt: new Date() }
      }
    );
    if (result.matchedCount === 0) {
        await explainMissedUpdate(sessionId, hostId, 'Only the host can invite people.', 'That user is already invited.');
      }
    });
    return invitee._id;
}

export async function removeAttendee(sessionId, hostId, attendeeId) {
  sessionId = checkId(sessionId, 'Session id');
  hostId = checkId(hostId, 'Host id');
  attendeeId = checkId(attendeeId, 'Attendee id');
  const col = await jamSessions();
  const result = await col.updateOne(
    { _id: sessionId, hostId: hostId, 'attendees.userId': attendeeId },
    { $pull: { attendees: { userId: attendeeId } }, $set: { updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) {
    await explainMissedUpdate(sessionId, hostId, 'Only the host can remove people.', 'That user is not invited.');
  }
}

export async function setRsvp(sessionId, userId, rsvpStatus) {
  sessionId = checkId(sessionId, 'Session id');
  userId = checkId(userId, 'User id');
  if (!RSVP_STATUSES.includes(rsvpStatus)) throw 'RSVP must be going, maybe, or declined.';
  const col = await jamSessions();
  const result = await col.updateOne(
    { _id: sessionId, attendees: { $elemMatch: { userId, rsvpStatus: { $ne: rsvpStatus } } } },
    { $set: { 'attendees.$.rsvpStatus': rsvpStatus, updatedAt: new Date() } }
  );
  if (result.modifiedCount > 0) return true;

  const session = await getSessionById(sessionId);
  if (!findAttendee(session, userId)) throw 'You were not invited to this session.';
  return false;
}

export async function setAttendance(sessionId, hostId, attendeeId, attended) {
  sessionId = checkId(sessionId, 'Session id');
  hostId = checkId(hostId, 'Host id');
  attendeeId = checkId(attendeeId, 'Attendee id');
  let value;
  if (attended === 'yes') value = true;
  else if (attended === 'no') value = false;
  else if (attended === '') value = null;
  else throw 'Attendance must be yes, no, or blank.';

  const col = await jamSessions();
  const result = await col.updateOne(
    { _id: sessionId, hostId: hostId, 'attendees.userId': attendeeId },
    { $set: { 'attendees.$.attended': value, updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) {
    await explainMissedUpdate(sessionId, hostId, 'Only the host can track attendance.', 'That user is not invited.');
  }
}

export async function deleteSession(sessionId, hostId) {
  sessionId = checkId(sessionId, 'Session id');
  hostId = checkId(hostId, 'Host id');
  const col = await jamSessions();
  const result = await col.deleteOne({ _id: sessionId, hostId: hostId });
  if (result.deletedCount === 0) {
    await explainMissedUpdate(sessionId, hostId, 'Only the host can delete this session.', 'Session not found.');
  }
}
