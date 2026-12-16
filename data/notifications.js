import { ObjectId } from 'mongodb';
import { getCollection } from '../config/mongoCollections.js';
import { isBlockedBetween } from './userSafety.js';

const notifications = getCollection('notifications');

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

export async function getNotificationsForUser(userId) {
  userId = checkId(userId, 'User id');
  const col = await notifications();
  return await col.find({ recipientId: userId }).sort({ createdAt: -1 }).limit(100).toArray();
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

export async function openNotification(notificationId, userId) {
  await setRead(notificationId, userId, true);
  const col = await notifications();
  const found = await col.findOne({ _id: checkId(notificationId, 'Notification id') }, { projection: { link: 1 } });
  if (!found) throw 'Notification not found.';
  const link = typeof found.link === 'string' ? found.link : '';
  if (!link.startsWith('/') || link.startsWith('//')) return '/notifications';
  return link;
}

export async function markAllRead(userId) {
  userId = checkId(userId, 'User id');
  const col = await notifications();
  await col.updateMany({ recipientId: userId, isRead: false }, { $set: { isRead: true } });
}