import { Router } from 'express';
import { userSafety } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();
export const postReportRoutes = Router();

function renderError(res, error) {
  if (error instanceof userSafety.UserSafetyError) {
    return res.status(error.status).render('user-safety/error', { title: 'Account safety', message: error.message });
  }
  console.error('Unable to complete account safety request.', error?.name);
  return res.status(500).render('user-safety/error', {
    title: 'Account safety', message: 'Account safety actions are temporarily unavailable. Please try again.'
  });
}

function renderReport(res, status, target, rootPath, values = {}) {
  const isPost = rootPath === '/posts';
  return res.status(status).render('user-safety/report', {
    title: isPost ? 'Report a post' : 'Report a user',
    target,
    isPost,
    formAction: `${rootPath}/${target.id}/report`,
    backHref: isPost ? `${rootPath}/${target.id}` : '/discovery',
    backLabel: isPost ? 'Back to post' : 'Back to Discovery',
    maxReasonLength: userSafety.maxReportReasonLength,
    maxDescriptionLength: userSafety.maxReportDescriptionLength,
    ...values
  });
}

function manageBlock(action, blockStatus) {
  return async (req, res) => {
    try {
      const changed = await action(req.session.user.id, req.params.userId);
      if (req.body?.returnTo === 'profile') {
        const profileId = req.params.userId.toLowerCase();
        if (changed) req.session.profileBlockFeedback = { profileId, status: blockStatus };
        return res.redirect(303, `/profile/${profileId}`);
      }
      return res.redirect(303, '/blocked-users');
    } catch (error) {
      return renderError(res, error);
    }
  };
}

router.post('/:userId/block', requireAuthentication, manageBlock(userSafety.blockUser, 'blocked'));
router.post('/:userId/unblock', requireAuthentication, manageBlock(userSafety.unblockUser, 'unblocked'));

function registerReportRoutes(reportRouter, { rootPath, getTarget, submit }) {
  reportRouter.get('/:targetId/report', requireAuthentication, async (req, res) => {
    try {
      const target = await getTarget(req.session.user.id, req.params.targetId);
      return renderReport(res, 200, target, rootPath, { submitted: req.query.submitted === '1' });
    } catch (error) {
      return renderError(res, error);
    }
  });

  reportRouter.post('/:targetId/report', requireAuthentication, async (req, res) => {
    const currentUserId = req.session.user.id;
    const { targetId } = req.params;
    const { reason, description } = req.body ?? {};
    try {
      await submit(currentUserId, targetId, reason, description);
      return res.redirect(303, `${rootPath}/${targetId}/report?submitted=1`);
    } catch (error) {
      if (!(error instanceof userSafety.UserSafetyError) || ![400, 409].includes(error.status)) {
        return renderError(res, error);
      }
      try {
        const target = await getTarget(currentUserId, targetId);
        return renderReport(res, error.status, target, rootPath, {
          errorMessage: error.message,
          reason: typeof reason === 'string' ? reason.slice(0, userSafety.maxReportReasonLength) : '',
          description: typeof description === 'string' ? description.slice(0, userSafety.maxReportDescriptionLength) : ''
        });
      } catch (targetError) {
        return renderError(res, targetError);
      }
    }
  });
}

registerReportRoutes(router, {
  rootPath: '/users',
  getTarget: userSafety.getReportTarget, submit: userSafety.reportUser
});
registerReportRoutes(postReportRoutes, {
  rootPath: '/posts',
  getTarget: userSafety.getPostReportTarget, submit: userSafety.reportPost
});

export async function showBlockedUsers(req, res) {
  try {
    const blockedUsers = await userSafety.getBlockedUsers(req.session.user.id);
    return res.render('user-safety/blocked-users', { title: 'Blocked users', blockedUsers });
  } catch (error) {
    return renderError(res, error);
  }
}

export function handleUserSafetyRequestError(error, _req, res, next) {
  if (error.status >= 400 && error.status < 500) {
    return renderError(res, new userSafety.UserSafetyError(error.status, 'The request could not be read.'));
  }
  return next(error);
}

export default router;
