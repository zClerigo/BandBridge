import { ObjectId } from "mongodb";
import { getCollection } from '../config/mongoCollections.js';
import { validateString } from '../helpers.js';

const posts = getCollection('posts');
const users = getCollection('users');

function validateId(id, name) {
    id = validateString(id, name);

    if (!ObjectId.isValid(id)) {
        throw new Error(`${name} is not a valid ObjectId.`);
    }

    return new ObjectId(id);
}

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

export async function findPostById(postId) {
    postId = validateId(postId, "Post ID");

    const postCollection = await posts();

    const post = await postCollection.findOne({_id: postId});

    if (!post) {
        throw new Error("Unable to find the post with the given ID.");
    }

    return post;

}

export async function findPostsByAuthor(authorId) {
    authorId = validateId(authorId, "Author ID");

    const postCollection = await posts();

    const allAuthorPosts = await postCollection
        .find({authorId})
        .sort({createdAt: -1})
        .toArray();

    return allAuthorPosts;

}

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