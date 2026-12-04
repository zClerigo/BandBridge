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
        throw new Error("Media URL must be a string.");
    }
    mediaUrl = mediaUrl.trim();

    if (mediaUrl !== "") {
        const url = URL.parse(mediaUrl);

        if (url === null) {
            throw new Error("The media URL is invalid.");
        }

        if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error("The URL protocol is invalid.");
        }
    }

    const userCollection = await users();
    const user = await userCollection.findOne({_id: authorId});

    if (!user) {
        throw new Error("User not found.");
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
        throw new Error("Could not create the post.");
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

