import { ObjectId } from 'mongodb';
import { messages, users } from '../config/mongoCollections.js';
import { runForContactPair } from './contactPairQueue.js';
import { isBlockedBetween } from './userSafety.js';

export const maxMessageLength = 2000;
export const messagingUnavailableMessage = 'Messaging is unavailable between these accounts.';

const userProjection = { _id: 1, firstName: 1, lastName: 1 };
const messageProjection = { _id: 1, senderId: 1, recipientId: 1, content: 1, createdAt: 1 };

export class MessagingError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseUserId(value) {
  if (typeof value !== 'string' || !/^[\da-f]{24}$/i.test(value)) {
    throw new MessagingError(400, 'Invalid user ID.');
  }
  return new ObjectId(value);
}

function publicUser({ _id, firstName, lastName }) {
  const name = [firstName, lastName].filter((part) => typeof part === 'string' && part.trim()).join(' ');
  return { id: _id.toHexString(), name: name || 'BandBridge user' };
}

function publicMessage(message) {
  return {
    id: message._id.toHexString(),
    senderId: message.senderId.toHexString(),
    recipientId: message.recipientId.toHexString(),
    content: message.content,
    createdAt: message.createdAt
  };
}

function parseParticipants(userId, otherUserId) {
  const ownId = parseUserId(userId);
  const otherId = parseUserId(otherUserId);
  if (ownId.equals(otherId)) throw new MessagingError(400, 'You cannot message yourself.');
  return { ownId, otherId };
}

async function findOtherUser(ownId, otherId) {
  const collection = await users();
  const participants = await collection.find({ _id: { $in: [ownId, otherId] } }, { projection: userProjection }).toArray();
  if (participants.length !== 2) throw new MessagingError(404, 'The conversation participant was not found.');

  return participants.find((user) => user._id.equals(otherId));
}

export async function getConversationParticipant(userId, otherUserId) {
  const { ownId, otherId } = parseParticipants(userId, otherUserId);
  return publicUser(await findOtherUser(ownId, otherId));
}

export async function sendMessage(senderId, recipientId, content) {
  const text = typeof content === 'string' ? content.trim() : '';
  if (!text || text.length > maxMessageLength) {
    throw new MessagingError(400, `Enter a message between 1 and ${maxMessageLength} characters.`);
  }

  const { ownId, otherId } = parseParticipants(senderId, recipientId);
  return runForContactPair(ownId, otherId, async () => {
    await findOtherUser(ownId, otherId);
    const collection = await messages();
    if (await isBlockedBetween(ownId.toHexString(), otherId.toHexString())) {
      throw new MessagingError(403, messagingUnavailableMessage);
    }

    const message = { senderId: ownId, recipientId: otherId, content: text, createdAt: new Date() };
    const { insertedId } = await collection.insertOne(message);
    return publicMessage({ ...message, _id: insertedId });
  });
}

export async function getConversation(userId, otherUserId) {
  const { ownId, otherId } = parseParticipants(userId, otherUserId);
  const otherUser = await findOtherUser(ownId, otherId);
  const collection = await messages();
  const [history, blocked] = await Promise.all([
    collection.find({
      $or: [{ senderId: ownId, recipientId: otherId }, { senderId: otherId, recipientId: ownId }]
    }, { projection: messageProjection }).sort({ createdAt: 1, _id: 1 }).toArray(),
    isBlockedBetween(ownId.toHexString(), otherId.toHexString())
  ]);

  return { otherUser: publicUser(otherUser), messages: history.map(publicMessage), canSend: !blocked };
}

export async function getConversationsForUser(userId) {
  const ownId = parseUserId(userId);
  const userCollection = await users();
  const user = await userCollection.findOne({ _id: ownId }, { projection: { _id: 1 } });
  if (!user) throw new MessagingError(404, 'The account was not found.');

  const collection = await messages();
  const conversations = await collection.aggregate([
    { $match: { $or: [{ senderId: ownId }, { recipientId: ownId }] } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: {
      _id: { $cond: [{ $eq: ['$senderId', ownId] }, '$recipientId', '$senderId'] },
      messageId: { $first: '$_id' },
      content: { $first: '$content' },
      createdAt: { $first: '$createdAt' }
    } },
    { $lookup: {
      from: userCollection.collectionName,
      localField: '_id',
      foreignField: '_id',
      pipeline: [{ $project: userProjection }],
      as: 'otherUser'
    } },
    { $unwind: '$otherUser' },
    { $sort: { createdAt: -1, messageId: -1 } }
  ]).toArray();

  return conversations.map(({ otherUser, content, createdAt }) => ({
    otherUser: publicUser(otherUser),
    latestMessage: { content, createdAt }
  }));
}
