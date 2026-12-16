import { ObjectId } from 'mongodb';
import { reports, users } from '../config/mongoCollections.js';
import { runForContactPair } from './contactPairQueue.js';
import { findPostAuthorName, findPostById, PostError } from './posts.js';

export const maxReportReasonLength = 120;
export const maxReportDescriptionLength = 2000;

const publicUserFields = { _id: 1, firstName: 1, lastName: 1 };
let pendingReportIndex;

export class UserSafetyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function parseUserId(value) {
  if (typeof value !== 'string' || !/^[\da-f]{24}$/i.test(value)) {
    throw new UserSafetyError(400, 'Invalid user ID.');
  }
  return new ObjectId(value);
}

function publicUser({ _id, firstName, lastName }) {
  const name = [firstName, lastName].filter((part) => typeof part === 'string' && part.trim()).join(' ');
  return { id: _id.toHexString(), name: name || 'BandBridge user' };
}

async function findParticipants(actorId, targetId, projection = publicUserFields, allowMissingActor = false) {
  const collection = await users();
  const accounts = await collection.find({ _id: { $in: [actorId, targetId] } }, { projection }).toArray();
  const actor = accounts.find((account) => account._id.equals(actorId));
  const target = accounts.find((account) => account._id.equals(targetId));
  if (!target || (!actor && !allowMissingActor)) throw new UserSafetyError(404, 'The user was not found.');
  return { collection, actor, target };
}

function validateTargetIds(currentUserId, targetUserId, selfMessage) {
  const actorId = parseUserId(currentUserId);
  const targetId = parseUserId(targetUserId);
  if (actorId.equals(targetId)) throw new UserSafetyError(400, selfMessage);
  return { actorId, targetId };
}

async function updateBlock(currentUserId, targetUserId, operation) {
  const { actorId, targetId } = validateTargetIds(currentUserId, targetUserId, 'You cannot block or unblock yourself.');
  return runForContactPair(actorId, targetId, async () => {
    const { collection } = await findParticipants(actorId, targetId);
    const result = await collection.updateOne({ _id: actorId }, { [operation]: { blockedUsers: targetId } });
    if (!result.matchedCount) throw new UserSafetyError(404, 'The user was not found.');
    return result.modifiedCount > 0;
  });
}

export function blockUser(currentUserId, targetUserId) {
  return updateBlock(currentUserId, targetUserId, '$addToSet');
}

export function unblockUser(currentUserId, targetUserId) {
  return updateBlock(currentUserId, targetUserId, '$pull');
}

export async function getBlockedUsers(currentUserId) {
  const id = parseUserId(currentUserId);
  const collection = await users();
  const account = await collection.findOne({ _id: id }, { projection: { blockedUsers: 1 } });
  if (!account) throw new UserSafetyError(404, 'The user was not found.');
  if (!Array.isArray(account.blockedUsers) || !account.blockedUsers.length) return [];

  const blocked = await collection.find({ _id: { $in: account.blockedUsers } }, { projection: publicUserFields })
    .sort({ firstName: 1, lastName: 1, _id: 1 }).toArray();
  return blocked.map(publicUser);
}

export async function getBlockState(currentUserId, targetUserId, { allowMissingActor = false } = {}) {
  const actorId = parseUserId(currentUserId);
  const targetId = parseUserId(targetUserId);
  if (actorId.equals(targetId)) return { hasBlocked: false, isBlocked: false };

  const { actor, target } = await findParticipants(actorId, targetId, { blockedUsers: 1 }, allowMissingActor);
  return actor ? blockState(actor, target) : null;
}

export async function isBlockedBetween(userAId, userBId) {
  const { isBlocked } = await getBlockState(userAId, userBId);
  return isBlocked;
}

function hasBlockedUser(account, otherId) {
  return Array.isArray(account.blockedUsers) && account.blockedUsers.some((blockedId) => otherId.equals(blockedId));
}

function blockState(actor, target) {
  const hasBlocked = hasBlockedUser(actor, target._id);
  return { hasBlocked, isBlocked: hasBlocked || hasBlockedUser(target, actor._id) };
}

export async function getUnblockedContactIds(currentUserId, candidateIds) {
  if (!candidateIds.length) return new Set();

  const actorId = parseUserId(currentUserId);
  const targetIds = candidateIds.map(parseUserId);
  const collection = await users();
  const accounts = await collection.find({ _id: { $in: [actorId, ...targetIds] } }, { projection: { blockedUsers: 1 } }).toArray();
  const actor = accounts.find((account) => account._id.equals(actorId));
  if (!actor) return new Set();

  return new Set(accounts
    .filter((account) => !account._id.equals(actorId) && !blockState(actor, account).isBlocked)
    .map((account) => account._id.toHexString()));
}

export async function getReportTarget(currentUserId, targetUserId) {
  const { actorId, targetId } = validateTargetIds(currentUserId, targetUserId, 'You cannot report yourself.');
  const { target } = await findParticipants(actorId, targetId);
  return publicUser(target);
}

function validateReportText(reason, description = '') {
  const cleanReason = typeof reason === 'string' ? reason.trim() : '';
  if (!cleanReason || cleanReason.length > maxReportReasonLength) {
    throw new UserSafetyError(400, `Enter a reason between 1 and ${maxReportReasonLength} characters.`);
  }
  if (typeof description !== 'string' || description.trim().length > maxReportDescriptionLength) {
    throw new UserSafetyError(400, `Enter a description of at most ${maxReportDescriptionLength} characters.`);
  }
  return { reason: cleanReason, description: description.trim() };
}

async function insertPendingReport(target, text) {
  const collection = await reports();
  pendingReportIndex ??= collection.createIndex({ reporterId: 1, contentType: 1, reportedUserId: 1, reportedContentId: 1 }, {
    name: 'unique_pending_report_target', unique: true, partialFilterExpression: { status: 'pending' }
  }).catch((error) => {
    pendingReportIndex = undefined;
    throw error;
  });
  await pendingReportIndex;

  try {
    await collection.insertOne({ ...target, ...text, status: 'pending', createdAt: new Date() });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.reporterId === 1) {
      throw new UserSafetyError(409, 'You already have a pending report for this target.');
    }
    throw error;
  }
}

export async function reportUser(currentUserId, targetUserId, reason, description) {
  const { actorId, targetId } = validateTargetIds(currentUserId, targetUserId, 'You cannot report yourself.');
  const text = validateReportText(reason, description);
  await findParticipants(actorId, targetId);
  await insertPendingReport({ reporterId: actorId, reportedUserId: targetId, reportedContentId: null, contentType: 'user' }, text);
}

async function findReportablePost(currentUserId, postId) {
  const reporterId = parseUserId(currentUserId);
  let post;
  try {
    post = await findPostById(postId);
  } catch (error) {
    if (error instanceof PostError) throw new UserSafetyError(error.status, error.message);
    throw error;
  }

  if (!(post.authorId instanceof ObjectId)) throw new Error('The post has an invalid author ID.');
  if (reporterId.equals(post.authorId)) throw new UserSafetyError(400, 'You cannot report your own post.');

  const collection = await users();
  const reporter = await collection.findOne({ _id: reporterId }, { projection: { _id: 1 } });
  if (!reporter) throw new UserSafetyError(404, 'The user was not found.');
  return { reporterId, post };
}

export async function getPostReportTarget(currentUserId, postId) {
  const { post } = await findReportablePost(currentUserId, postId);
  return {
    id: post._id.toHexString(),
    name: await findPostAuthorName(post.authorId),
    excerpt: post.content.length > 240 ? `${post.content.slice(0, 240)}…` : post.content
  };
}

export async function reportPost(currentUserId, postId, reason, description) {
  const text = validateReportText(reason, description);
  const { reporterId, post } = await findReportablePost(currentUserId, postId);
  await insertPendingReport({ reporterId, reportedUserId: post.authorId, reportedContentId: post._id, contentType: 'post' }, text);
}
