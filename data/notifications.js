import { ObjectId } from 'mongodb';
import { getCollection } from '../config/mongoCollections.js';
import { isBlockedBetween } from './userSafety.js';
import { BandError, getBandById } from './bands.js';
import { findCollaborationRequestById } from './collaborationRequests.js';
import { getSessionForUser } from './jamSessions.js';
import { getConversationParticipant, MessagingError } from './messages.js';

const notifications = getCollection('notifications');
const pageSize = 100;

export const NOTIFICATION_TYPES = ['message', 'collaboration_request', 'band_invite', 'jam_session', 'booking'];

function checkId(id, name) {
  if (id instanceof ObjectId) return id;
  if (typeof id !== 'string') throw `${name} must be a string.`;
  id = id.trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) throw `${name} is not a valid id.`;
  return new ObjectId(id);
}

function checkOptionalId(id, name) {
  if (id === undefined || id === null || id === '') return null;
  return checkId(id, name);
}

function linkFor(type, senderId, relatedId) {
  if (type === 'message' || type === 'booking') return senderId ? '/messages/' + senderId.toHexString() : '/messages';
  if (type === 'jam_session') return relatedId ? '/jam-sessions/' + relatedId.toHexString() : '/jam-sessions';
  if (type === 'collaboration_request') return relatedId ? '/collaboration-requests/' + relatedId.toHexString() : '/collaboration-requests';
  return relatedId ? '/bands/' + relatedId.toHexString() : '/bands';
}

export async function createNotification(recipientId, senderId, type, message, relatedId) {
  recipientId = checkId(recipientId, 'Recipient id');
  senderId = checkOptionalId(senderId, 'Sender id');
  relatedId = checkOptionalId(relatedId, 'Related id');
  if (!NOTIFICATION_TYPES.includes(type)) throw 'Unknown notification type.';
  if (typeof message !== 'string' || message.trim() === '') throw 'Notification message is required.';
  message = message.trim().slice(0, 200);

  if (senderId && senderId.equals(recipientId)) return null;
  if (senderId && await isBlockedBetween(senderId.toHexString(), recipientId.toHexString())) return null;

  const now = new Date();
  const link = linkFor(type, senderId, relatedId);
  const col = await notifications();

  if (type === 'message' && senderId) {
    await col.updateOne(
      { recipientId: recipientId, senderId: senderId, type: 'message', isRead: false },
      { $set: { message: message, relatedId: relatedId, link: link, createdAt: now } },
      { upsert: true }
    );
    return true;
  }

  await col.insertOne({
    recipientId: recipientId,
    senderId: senderId,
    type: type,
    message: message,
    relatedId: relatedId,
    link: link,
    isRead: false,
    createdAt: now
  });
  return true;
}

export async function notify(recipientId, senderId, type, message, relatedId) {
  try {
    return await createNotification(recipientId, senderId, type, message, relatedId);
  } catch (e) {
    console.error('Unable to create notification.', e);
    return null;
  }
}

export async function getNotificationsForUser(userId, requestedPage) {
  userId = checkId(userId, 'User id');
  const number = typeof requestedPage === 'string' && /^[1-9]\d*$/.test(requestedPage) ? Number(requestedPage) : 1;
  const page = Number.isSafeInteger(number * pageSize) ? number : 1;
  const col = await notifications();
  const list = await col.find({ recipientId: userId })
    .sort({ isRead: 1, createdAt: -1, _id: -1 })
    .skip((page - 1) * pageSize)
    .limit(pageSize + 1)
    .toArray();
  return { list: list.slice(0, pageSize), page, hasNext: list.length > pageSize };
}

export async function countUnread(userId) {
  userId = checkId(userId, 'User id');
  const col = await notifications();
  return await col.countDocuments({ recipientId: userId, isRead: false });
}

export async function setRead(notificationId, userId, isRead) {
  notificationId = checkId(notificationId, 'Notification id');
  userId = checkId(userId, 'User id');
  const col = await notifications();
  const result = await col.updateOne({ _id: notificationId, recipientId: userId }, { $set: { isRead: isRead } });
  if (result.matchedCount === 0) throw 'Notification not found.';
}

async function availableLink({ type, senderId, relatedId }, userId) {
  if (!NOTIFICATION_TYPES.includes(type)) return null;
  try {
    if (type === 'jam_session' && relatedId &&
        !await getSessionForUser(relatedId, userId, { allowMissing: true })) return null;
    if (type === 'collaboration_request' && relatedId &&
        !await findCollaborationRequestById(relatedId.toHexString(), userId.toHexString(), { allowMissing: true })) return null;
    if (type === 'band_invite' && relatedId) await getBandById(relatedId, userId);
    if ((type === 'message' || type === 'booking') && senderId) {
      await getConversationParticipant(userId.toHexString(), senderId.toHexString());
    }
    return linkFor(type, senderId, relatedId);
  } catch (error) {
    if (error instanceof BandError && error.status === 404) return null;
    if (error instanceof MessagingError && [400, 404].includes(error.status)) return null;
    throw error;
  }
}

export async function openNotification(notificationId, userId) {
  notificationId = checkId(notificationId, 'Notification id');
  userId = checkId(userId, 'User id');
  const col = await notifications();
  const found = await col.findOneAndUpdate(
    { _id: notificationId, recipientId: userId },
    { $set: { isRead: true } },
    { projection: { type: 1, senderId: 1, relatedId: 1 } }
  );
  if (!found) throw 'Notification not found.';
  return availableLink(found, userId);
}

export async function markAllRead(userId) {
  userId = checkId(userId, 'User id');
  const col = await notifications();
  await col.updateMany({ recipientId: userId, isRead: false }, { $set: { isRead: true } });
}
