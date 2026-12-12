import { Router } from 'express';
import { userSafety } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();

function renderError(res, error) {
  if (error instanceof userSafety.UserSafetyError) {
    return res.status(error.status).render('user-safety/error', { title: 'Account safety', message: error.message });
  }
  console.error('Unable to complete account safety request.', error?.name);
  return res.status(500).render('user-safety/error', {
    title: 'Account safety', message: 'Account safety actions are temporarily unavailable. Please try again.'
  });
}

function renderReport(res, status, target, values = {}) {
  return res.status(status).render('user-safety/report', {
    title: 'Report a user', target,
    maxReasonLength: userSafety.maxReportReasonLength,
    maxDescriptionLength: userSafety.maxReportDescriptionLength,
    ...values
  });
}

function manageBlock(action) {
  return async (req, res) => {
    try {
      await action(req.session.user.id, req.params.userId);
      return res.redirect(303, '/blocked-users');
    } catch (error) {
      return renderError(res, error);
    }
  };
}

router.post('/:userId/block', requireAuthentication, manageBlock(userSafety.blockUser));
router.post('/:userId/unblock', requireAuthentication, manageBlock(userSafety.unblockUser));

router.get('/:userId/report', requireAuthentication, async (req, res) => {
  try {
    const target = await userSafety.getReportTarget(req.session.user.id, req.params.userId);
    return renderReport(res, 200, target, { submitted: req.query.submitted === '1' });
  } catch (error) {
    return renderError(res, error);
  }
});

router.post('/:userId/report', requireAuthentication, async (req, res) => {
  const currentUserId = req.session.user.id;
  const { userId } = req.params;
  const { reason, description } = req.body ?? {};
  try {
    await userSafety.reportUser(currentUserId, userId, reason, description);
    return res.redirect(303, `/users/${userId}/report?submitted=1`);
  } catch (error) {
    if (!(error instanceof userSafety.UserSafetyError) || ![400, 409].includes(error.status)) {
      return renderError(res, error);
    }
    try {
      const target = await userSafety.getReportTarget(currentUserId, userId);
      return renderReport(res, error.status, target, {
        errorMessage: error.message,
        reason: typeof reason === 'string' ? reason.slice(0, userSafety.maxReportReasonLength) : '',
        description: typeof description === 'string' ? description.slice(0, userSafety.maxReportDescriptionLength) : ''
      });
    } catch (targetError) {
      return renderError(res, targetError);
    }
  }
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
