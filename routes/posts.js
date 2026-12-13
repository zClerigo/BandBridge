// This file is implemented by Pratiksha Dadhania.
import { Router } from 'express';
import { postsData } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';
import { postReportRoutes } from './userSafety.js';

const router = Router();
const timeFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

router.use(postReportRoutes);

router.get('/', async (_req, res) => {
    const posts = await postsData.listPosts();
    return res.render('posts/index', {
        title: 'Posts',
        posts: posts.map((post) => ({
            ...post,
            timestamp: post.createdAt.toISOString(),
            displayTime: timeFormat.format(post.createdAt)
        }))
    });
});

router.get('/new', requireAuthentication, (_req, res) => {
    return res.render('posts/createPost', { title: 'Create a New Post', limits: postsData.postLimits });
});

router.post('/', requireAuthentication, async (req, res) => {
    const { content, mediaUrl } = req.body ?? {};
    const post = await postsData.createNewPost(req.session.user.id, content, mediaUrl);
    return res.redirect(303, '/posts/' + post._id);
});

router.get('/:postId', async (req, res) => {
    const post = await postsData.findPostById(req.params.postId);
    const author = await postsData.findPostAuthorName(post.authorId);
    return res.render('posts/viewPost', {
        title: 'View Post',
        post,
        author,
        isAuthor: post.authorId.toString() === res.locals.user?.id,
        limits: postsData.postLimits
    });
});

router.get('/author/:authorId', async (req, res) => {
    return res.json(await postsData.findPostsByAuthor(req.params.authorId));
});

router.patch('/:postId', requireAuthentication, async (req, res) => {
    const { content, mediaUrl } = req.body ?? {};
    return res.json(await postsData.editExistingPost(req.params.postId, req.session.user.id, content, mediaUrl));
});

router.delete('/:postId', requireAuthentication, async (req, res) => {
    return res.json(await postsData.deleteExistingPost(req.params.postId, req.session.user.id));
});

router.post('/:postId/like', requireAuthentication, async (req, res) => {
    return res.json(await postsData.likePost(req.params.postId, req.session.user.id));
});

router.post('/:postId/unlike', requireAuthentication, async (req, res) => {
    return res.json(await postsData.unlikePost(req.params.postId, req.session.user.id));
});

router.post('/:postId/comments', requireAuthentication, async (req, res) => {
    return res.json(await postsData.addComment(req.params.postId, req.session.user.id, req.body?.content));
});

router.get('/:postId/edit', requireAuthentication, async (req, res) => {
    const post = await postsData.findPostById(req.params.postId);
    if (post.authorId.toString() !== req.session.user.id) {
        throw new postsData.PostError(403, 'You do not have permission to edit this post.');
    }
    return res.render('posts/editPost', { title: 'Edit Post', post, limits: postsData.postLimits });
});

export function handlePostsError(error, _req, res, next) {
    if (res.headersSent) return next(error);
    if (error instanceof postsData.PostError) return res.status(error.status).type('text').send(error.message);
    if (error.status >= 400 && error.status < 500) {
        return res.status(error.status).type('text').send('The posts request could not be read. Check your input and try again.');
    }
    console.error('Unable to complete posts request.', error?.name);
    return res.status(500).type('text').send('Posts are temporarily unavailable. Please try again.');
}

export default router;
