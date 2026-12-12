// This file is implemented by Pratiksha Dadhania.
import { Router } from 'express';
import { postsData } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();

router.get('/new', requireAuthentication, async (req, res) => {
    return res.render('posts/createPost', {
        title: 'Create a New Post'
    });
});

router.post('/', requireAuthentication, async (req, res) => {
    const authorId = req.session?.user?.id;

    if (!authorId) {
        return res.status(401).send("Please log in to create a post.");
    }

    const content = req.body?.content;
    const mediaUrl = req.body?.mediaUrl;

    try {
        const newPost = await postsData.createNewPost(authorId, content, mediaUrl);
        return res.redirect(303, `/posts/${newPost._id}`);
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

router.get('/:postId', async (req, res) => {
    const postId = req.params.postId;
    const userId = req.session?.user?.id;

    try {
        const post = await postsData.findPostById(postId);
        const isAuthor = Boolean(userId && post.authorId.toString() === userId.toString());
        return res.status(200).render('posts/viewPost', {
            title: 'View Post',
            post: post,
            isAuthor: isAuthor
        });
    } catch (e) {
        return res.status(404).send(e.message);
    }
});

router.get('/author/:authorId', async (req, res) => {
    const authorId = req.params.authorId;

    try {
        const posts = await postsData.findPostsByAuthor(authorId);
        return res.status(200).json(posts);
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

router.patch('/:postId', requireAuthentication, async (req, res) => {
    const authorId = req.session?.user?.id;

    if (!authorId) {
        return res.status(401).send("Please log in to edit a post.");
    }

    const postId = req.params.postId;
    const content = req.body?.content;
    const mediaUrl = req.body?.mediaUrl;

    try {
        const editedPost = await postsData.editExistingPost(postId, authorId, content, mediaUrl);
        return res.status(200).json(editedPost);
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

router.delete('/:postId', requireAuthentication, async (req, res) => {
    const authorId = req.session?.user?.id;

    if (!authorId) {
        return res.status(401).send("Please log in to delete a post.");
    }

    const postId = req.params.postId;

    try {
        const deletedPost = await postsData.deleteExistingPost(postId, authorId);
        return res.status(200).json(deletedPost);
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

router.post('/:postId/like', requireAuthentication, async (req, res) => {
    const userId = req.session?.user?.id;

    if (!userId) {
        return res.status(401).send("Please log in to like a post.");
    }

    const postId = req.params.postId;

    try {
        const likedPost = await postsData.likePost(postId, userId);
        return res.status(200).json(likedPost);
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

router.post('/:postId/unlike', requireAuthentication, async (req, res) => {
    const userId = req.session?.user?.id;

    if (!userId) {
        return res.status(401).send("Please log in to unlike a post.");
    }

    const postId = req.params.postId;

    try {
        const unlikedPost = await postsData.unlikePost(postId, userId);
        return res.status(200).json(unlikedPost);
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

router.post('/:postId/comments', requireAuthentication, async (req, res) => {
    const userId = req.session?.user?.id;

    if (!userId) {
        return res.status(401).send("Please log in to comment on a post.");
    }

    const postId = req.params.postId;
    const content = req.body?.content;

    try {
        const commentPost = await postsData.addComment(postId, userId, content);
        return res.status(200).json(commentPost);
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

router.get('/:postId/edit', requireAuthentication, async (req, res) => {
    const authorId = req.session?.user?.id;

    if (!authorId) {
        return res.status(401).send("Please log in to edit a post.");
    }

    const postId = req.params.postId;

    try {
        const post = await postsData.findPostById(postId);

        if (post.authorId.toString() !== authorId.toString()) {
            return res.status(403).send("You do not have permission to edit this post.");
        }
        return res.render('posts/editPost', {
            title: 'Edit Post',
            post: post
        });
    } catch (e) {
        return res.status(400).send(e.message);
    }
});

export default router;