// This file is implemented by Pratiksha Dadhania.

import { ObjectId } from "mongodb";
import { getCollection } from '../config/mongoCollections.js';

const posts = getCollection('posts');
const users = getCollection('users');
const publicPostFields = {
    authorId: 1, content: 1, mediaUrl: 1, likes: 1,
    'comments.userId': 1, 'comments.content': 1, 'comments.createdAt': 1, createdAt: 1, updatedAt: 1
};
const publicNameFields = { firstName: 1, lastName: 1 };

export const postLimits = { content: 2000, comment: 500, mediaUrl: 2048 };

export class PostError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function validateContent(value, label, maxLength) {
    if (typeof value !== 'string' || value.trim() === '' || value.trim().length > maxLength) {
        throw new PostError(400, label + ' must be between 1 and ' + maxLength + ' characters.');
    }
    return value.trim();
}

function validateMediaUrl(value) {
    if (typeof value !== 'string' || value.trim().length > postLimits.mediaUrl) {
        throw new PostError(400, 'Media URL must be a string of at most ' + postLimits.mediaUrl + ' characters.');
    }
    const mediaUrl = value.trim();
    if (!mediaUrl) return '';
    const url = URL.parse(mediaUrl);
    if (!url) throw new PostError(400, 'Enter a valid media URL.');
    if (!['http:', 'https:'].includes(url.protocol)) {
        throw new PostError(400, 'The media URL must use HTTP or HTTPS.');
    }
    return mediaUrl;
}

function authorName(author) {
    return [author?.firstName, author?.lastName]
        .filter((part) => typeof part === 'string' && part.trim()).join(' ') || 'Unknown author';
}

export async function listPosts() {
    const collection = await posts();
    const userCollection = await users();
    const results = await collection.aggregate([
        { $sort: { createdAt: -1, _id: -1 } },
        { $project: { authorId: 1, content: 1, mediaUrl: 1, createdAt: 1 } },
        {
            $lookup: {
                from: userCollection.collectionName,
                localField: 'authorId',
                foreignField: '_id',
                pipeline: [{ $project: publicNameFields }],
                as: 'author'
            }
        }
    ]).toArray();
    return results.map(({ author, ...post }) => ({ ...post, authorName: authorName(author[0]) }));
}

export async function findPostAuthorName(id) {
    const collection = await users();
    return authorName(await collection.findOne({ _id: id }, { projection: publicNameFields }));
}

// Checks if the ID is valid and converts it into an ObjectId.
function validateId(id, name) {
    if (typeof id !== 'string' || !ObjectId.isValid(id.trim())) {
        throw new PostError(400, name + ' is not a valid ObjectId.');
    }
    return new ObjectId(id.trim());
}

// Creates a new post and stores it in the database.
export async function createNewPost(authorId, content, mediaUrl = "") {
    authorId = validateId(authorId, "Author ID");
    content = validateContent(content, "Post content", postLimits.content);

    mediaUrl = validateMediaUrl(mediaUrl);

    const userCollection = await users();
    const user = await userCollection.findOne({_id: authorId}, {projection: {_id: 1}});

    if (!user) {
        throw new PostError(404, "Unable to find the user.");
    }

    const currentDate = new Date();

    const newPost = {
        authorId,
        content,
        mediaUrl,
        likes: [],
        comments: [],
        createdAt: currentDate,
        updatedAt: currentDate
    };

    const postCollection = await posts();
    const insertResult = await postCollection.insertOne(newPost);

    if (!insertResult.acknowledged) {
        throw new Error("Unable to create the post.");
    }

    if (!insertResult.insertedId) {
        throw new Error("Post ID was not generated.");
    }

    return newPost;

}

// Retrieves a post using the given post ID.
export async function findPostById(postId) {
    postId = validateId(postId, "Post ID");

    const postCollection = await posts();

    const post = await postCollection.findOne({_id: postId}, {projection: publicPostFields});

    if (!post) {
        throw new PostError(404, "Unable to find the post with the given ID.");
    }

    return post;

}

// Retrieves all posts created by the given author.
export async function findPostsByAuthor(authorId) {
    authorId = validateId(authorId, "Author ID");
    const userCollection = await users();
    if (!await userCollection.findOne({_id: authorId}, {projection: {_id: 1}})) {
        throw new PostError(404, 'The post author was not found.');
    }

    const postCollection = await posts();

    const allAuthorPosts = await postCollection
        .find({authorId}, {projection: publicPostFields})
        .sort({createdAt: -1, _id: -1})
        .toArray();

    return allAuthorPosts;

}

// Users can edit their own posts.
export async function editExistingPost(postId, authorId, content, mediaUrl) {

    postId = validateId(postId, "Post ID");
    authorId = validateId(authorId, "Author ID");
    content = validateContent(content, "Post content", postLimits.content);

    if (mediaUrl !== undefined) mediaUrl = validateMediaUrl(mediaUrl);

    const postCollection = await posts();

    const existingPost = await postCollection.findOne({_id: postId}, {projection: {authorId: 1}});

    if (!existingPost) {
        throw new PostError(404, "Unable to find the post with the given ID.");
    }

    if (existingPost.authorId.toString() !== authorId.toString()) {
        throw new PostError(403, "You do not have permission to edit this post.");
    }

    const updatedPost = {
        content,
        updatedAt: new Date()
    };

    if (typeof mediaUrl === "string") {
        updatedPost.mediaUrl = mediaUrl;
    }

    const postUpdateResult = await postCollection.updateOne(
        {_id: postId, authorId},
        {$set: updatedPost}
    );

    if (!postUpdateResult.acknowledged) {
        throw new Error("Unable to update the post.");
    }

    if (postUpdateResult.matchedCount === 0) {
        throw new PostError(404, "Post not found.");
    }

    return await findPostById(postId.toString());

}

// Users can delete their own posts.
export async function deleteExistingPost(postId, authorId) {

    postId = validateId(postId, "Post ID");
    authorId = validateId(authorId, "Author ID");

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId}, {projection: {authorId: 1}});

    if (!existingPost) {
        throw new PostError(404, "Unable to find the post with the given ID.");
    }

    if (existingPost.authorId.toString() !== authorId.toString()) {
        throw new PostError(403, "You do not have permission to delete this post.");
    }

    const postDeleteResult = await postCollection.deleteOne({
        _id: postId,
        authorId: authorId
    });

    if (!postDeleteResult.acknowledged) {
        throw new Error("Unable to delete the post.");
    }

    if (postDeleteResult.deletedCount === 0) {
        throw new PostError(404, "No post was deleted.");
    }

    return true;

}

// Users can like a post (only once).
export async function likePost(postId, userId) {

    postId = validateId(postId, "Post ID");
    userId = validateId(userId, "User ID");

    const userCollection = await users();
    const user = await userCollection.findOne({_id: userId}, {projection: {_id: 1}});

    if (!user) {
        throw new PostError(404, "Unable to find the user.");
    }

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId}, {projection: {authorId: 1}});

    if (!existingPost) {
        throw new PostError(404, "Unable to find the post with the given ID.");
    }

    const postLikeResult = await postCollection.updateOne(
        {_id: postId},
        {$addToSet: {likes: userId}}
    );

    if (!postLikeResult.acknowledged) {
        throw new Error("Unable to like the post.");
    }

    if (postLikeResult.matchedCount === 0) {
        throw new PostError(404, "Post not found.");
    }

    return true;
}

// Users can remove their like from a post.
export async function unlikePost(postId, userId) {

    postId = validateId(postId, "Post ID");
    userId = validateId(userId, "User ID");

    const userCollection = await users();
    const user = await userCollection.findOne({_id: userId}, {projection: {_id: 1}});

    if (!user) {
        throw new PostError(404, "Unable to find the user.");
    }

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId}, {projection: {authorId: 1}});

    if (!existingPost) {
        throw new PostError(404, "Unable to find the post with the given ID.");
    }

    const postUnlikeResult = await postCollection.updateOne(
        {_id: postId},
        {$pull: {likes: userId}}
    );

    if (!postUnlikeResult.acknowledged) {
        throw new Error("Unable to unlike the post.");
    }

    if (postUnlikeResult.matchedCount === 0) {
        throw new PostError(404, "Post not found.");
    }

    return true;
}

// Users can leave comments on posts.
export async function addComment(postId, userId, content) {

    postId = validateId(postId, "Post ID");
    userId = validateId(userId, "User ID");
    content = validateContent(content, "Comment content", postLimits.comment);

    const userCollection = await users();
    const user = await userCollection.findOne({_id: userId}, {projection: {_id: 1}});

    if (!user) {
        throw new PostError(404, "Unable to find the user.");
    }

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId}, {projection: {authorId: 1}});

    if (!existingPost) {
        throw new PostError(404, "Unable to find the post with the given ID.");
    }

    const comment = {
        userId,
        content,
        createdAt: new Date()
    };

    const postCommentResult = await postCollection.updateOne(
        {_id: postId},
        {$push: {comments: comment}}
    );

    if (!postCommentResult.acknowledged) {
        throw new Error("Unable to add the comment.");
    }

    if (postCommentResult.matchedCount === 0) {
        throw new PostError(404, "Post not found.");
    }

    return true;
}
