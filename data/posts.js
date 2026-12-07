import { getCollection } from '../config/mongoCollections.js';
import { validateObjectId, validateString, optionalUrl } from '../helpers.js';

const posts = getCollection('posts');

export async function createPost(authorId, content, mediaUrl) {
  content = validateString(content, 'Post text');
  if (content.length > 1000) throw 'Post text must be 1000 characters or fewer.';
  mediaUrl = optionalUrl(mediaUrl, 'Image URL');
  const now = new Date();
  const col = await posts();
  const result = await col.insertOne({
    authorId: validateObjectId(authorId, 'Author id'),
    content: content,
    mediaUrl: mediaUrl,
    likes: [],
    comments: [],
    createdAt: now,
    updatedAt: now
  });
  return result.insertedId;
}

export async function getPostsByAuthor(authorId) {
  const col = await posts();
  return await col.find({ authorId: validateObjectId(authorId, 'Author id') }).sort({ createdAt: -1 }).toArray();
}

export async function getPostById(postId) {
  const col = await posts();
  const post = await col.findOne({ _id: validateObjectId(postId, 'Post id') });
  if (!post) throw 'Post not found.';
  return post;
}

// Filtering on authorId means only the owner can edit or delete a post.
export async function updatePost(postId, authorId, content, mediaUrl) {
  content = validateString(content, 'Post text');
  if (content.length > 1000) throw 'Post text must be 1000 characters or fewer.';
  mediaUrl = optionalUrl(mediaUrl, 'Image URL');
  const col = await posts();
  const result = await col.updateOne(
    { _id: validateObjectId(postId, 'Post id'), authorId: validateObjectId(authorId, 'Author id') },
    { $set: { content: content, mediaUrl: mediaUrl, updatedAt: new Date() } }
  );
  if (result.matchedCount === 0) throw 'Post not found.';
}

export async function deletePost(postId, authorId) {
  const col = await posts();
  const result = await col.deleteOne({
    _id: validateObjectId(postId, 'Post id'),
    authorId: validateObjectId(authorId, 'Author id')
  });
  if (result.deletedCount === 0) throw 'Post not found.';
}