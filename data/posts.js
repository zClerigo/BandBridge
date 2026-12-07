// This file is implemented by Pratiksha Dadhania.

import { ObjectId } from "mongodb";
import { getCollection } from '../config/mongoCollections.js';
import { validateString } from '../helpers.js';

const posts = getCollection('posts');
const users = getCollection('users');

// Checks if the ID is valid and converts it into an ObjectId.
function validateId(id, name) {
    id = validateString(id, name);

    if (!ObjectId.isValid(id)) {
        throw new Error(`${name} is not a valid ObjectId.`);
    }

    return new ObjectId(id);
}

// Creates a new post and stores it in the database.
export async function createNewPost(authorId, content, mediaUrl = "") {
    authorId = validateId(authorId, "Author ID");
    content = validateString(content, "Post content");

    if (typeof mediaUrl !== "string") {
        throw new Error("The media URL must be a string.");
    }
    mediaUrl = mediaUrl.trim();

    if (mediaUrl !== "") {
        const url = URL.parse(mediaUrl);

        if (url === null) {
            throw new Error("The media URL is invalid.");
        }

        if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error("The URL protocol is invalid. The URL must use HTTP or HTTPS.");
        }
    }

    const userCollection = await users();
    const user = await userCollection.findOne({_id: authorId});

    if (!user) {
        throw new Error("Unable to find the user.");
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

    const post = await postCollection.findOne({_id: postId});

    if (!post) {
        throw new Error("Unable to find the post with the given ID.");
    }

    return post;

}

// Retrieves all posts created by the given author.
export async function findPostsByAuthor(authorId) {
    authorId = validateId(authorId, "Author ID");

    const postCollection = await posts();

    const allAuthorPosts = await postCollection
        .find({authorId})
        .sort({createdAt: -1})
        .toArray();

    return allAuthorPosts;

}

// Users can edit their own posts.
export async function editExistingPost(postId, authorId, content, mediaUrl) {

    postId = validateId(postId, "Post ID");
    authorId = validateId(authorId, "Author ID");
    content = validateString(content, "Post content");

    if (typeof mediaUrl === "string") {
        mediaUrl = mediaUrl.trim();
    } else if (mediaUrl !== undefined) {
        throw new Error("The media URL must be a string.");
    }

    let url;

    if (mediaUrl !== undefined && mediaUrl !== "") {
        url = URL.parse(mediaUrl);
    }

    if (url === null) {
        throw new Error("The media URL is invalid.");
    }

    if (url !== undefined && !["http:", "https:"].includes(url.protocol)) {
        throw new Error("The URL protocol is invalid. The URL must use HTTP or HTTPS.");
    }

    const postCollection = await posts();

    const existingPost = await postCollection.findOne({_id: postId});

    if (!existingPost) {
        throw new Error("Unable to find the post with the given ID.");
    }

    if (existingPost.authorId.toString() !== authorId.toString()) {
        throw new Error("You do not have permission to edit this post.");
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
        throw new Error("Post not found.");
    }

    return await findPostById(postId.toString());

}

// Users can delete their own posts.
export async function deleteExistingPost(postId, authorId) {

    postId = validateId(postId, "Post ID");
    authorId = validateId(authorId, "Author ID");

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId});

    if (!existingPost) {
        throw new Error("Unable to find the post with the given ID.");
    }

    if (existingPost.authorId.toString() !== authorId.toString()) {
        throw new Error("You do not have permission to delete this post.");
    }

    const postDeleteResult = await postCollection.deleteOne({
        _id: postId,
        authorId: authorId
    });

    if (!postDeleteResult.acknowledged) {
        throw new Error("Unable to delete the post.");
    }

    if (postDeleteResult.deletedCount === 0) {
        throw new Error("No post was deleted.");
    }

    return true;

}

// Users can like a post (only once).
export async function likePost(postId, userId) {

    postId = validateId(postId, "Post ID");
    userId = validateId(userId, "User ID");

    const userCollection = await users();
    const user = await userCollection.findOne({_id: userId});

    if (!user) {
        throw new Error("Unable to find the user.");
    }

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId});

    if (!existingPost) {
        throw new Error("Unable to find the post with the given ID.");
    }

    const postLikeResult = await postCollection.updateOne(
        {_id: postId},
        {$addToSet: {likes: userId}}
    );

    if (!postLikeResult.acknowledged) {
        throw new Error("Unable to like the post.");
    }

    if (postLikeResult.matchedCount === 0) {
        throw new Error("Post not found.");
    }

    return true;    
}

// Users can remove their like from a post.
export async function unlikePost(postId, userId) {

    postId = validateId(postId, "Post ID");
    userId = validateId(userId, "User ID");

    const userCollection = await users();
    const user = await userCollection.findOne({_id: userId});

    if (!user) {
        throw new Error("Unable to find the user.");
    }

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId});

    if (!existingPost) {
        throw new Error("Unable to find the post with the given ID.");
    }

    const postUnlikeResult = await postCollection.updateOne(
        {_id: postId},
        {$pull: {likes: userId}}
    );

    if (!postUnlikeResult.acknowledged) {
        throw new Error("Unable to unlike the post.");
    }

    if (postUnlikeResult.matchedCount === 0) {
        throw new Error("Post not found.");
    }

    return true;    
}

// Users can leave comments on posts.
export async function addComment(postId, userId, content) {

    postId = validateId(postId, "Post ID");
    userId = validateId(userId, "User ID");
    content = validateString(content, "Comment content");

    const userCollection = await users();
    const user = await userCollection.findOne({_id: userId});

    if (!user) {
        throw new Error("Unable to find the user.");
    }

    const postCollection = await posts();
    const existingPost = await postCollection.findOne({_id: postId});

    if (!existingPost) {
        throw new Error("Unable to find the post with the given ID.");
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
        throw new Error("Post not found.");
    }

    return true;    
}
