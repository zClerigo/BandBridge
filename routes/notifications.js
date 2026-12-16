import { Router } from 'express';
import { notificationsData } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();
const timeFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });

function fail(res, status, e) {
  if (typeof e !== 'string') {
    console.error(e);
    e = 'Notifications are temporarily unavailable. Please try again.';
    status = 500;
  }
  res.status(status).render('error', { title: 'Notifications', error: e });
}

export async function exposeUnreadCount(req, res, next) {
  res.locals.unreadNotifications = 0;
  if (res.locals.user) {
    try {
      res.locals.unreadNotifications = await notificationsData.countUnread(res.locals.user.id);
    } catch (e) {
      console.error('Unable to count notifications.', e);
    }
  }
  next();
}

router.use(requireAuthentication);

router.get('/', async (req, res) => {
  try {
    const { list, page, hasNext } = await notificationsData.getNotificationsForUser(req.session.user.id, req.query.page);
    const rows = [];
    for (let i = 0; i < list.length; i++) {
      rows.push({
        _id: list[i]._id,
        message: list[i].message,
        isRead: list[i].isRead,
        timestamp: list[i].createdAt.toISOString(),
        displayTime: timeFormat.format(list[i].createdAt)
      });
    }
    res.render('notifications/index', {
      title: 'Notifications',
      notifications: rows,
      page,
      showPagination: page > 1 || hasNext,
      previousPageUrl: page === 2 ? '/notifications' : page > 2 ? `/notifications?page=${page - 1}` : null,
      nextPageUrl: hasNext ? `/notifications?page=${page + 1}` : null
    });
  } catch (e) {
    fail(res, 500, e);
  }
});

router.post('/read-all', async (req, res) => {
  try {
    await notificationsData.markAllRead(req.session.user.id);
    res.redirect(303, '/notifications');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.post('/:id/open', async (req, res) => {
  try {
    const link = await notificationsData.openNotification(req.params.id, req.session.user.id);
    if (link) return res.redirect(303, link);
    res.status(404).render('notifications/unavailable', { title: 'Notification target unavailable' });
  } catch (e) {
    fail(res, 404, e);
  }
});

router.post('/:id/read', async (req, res) => {
  try {
    await notificationsData.setRead(req.params.id, req.session.user.id, true);
    res.redirect(303, '/notifications');
  } catch (e) {
    fail(res, 404, e);
  }
});

router.post('/:id/unread', async (req, res) => {
  try {
    await notificationsData.setRead(req.params.id, req.session.user.id, false);
    res.redirect(303, '/notifications');
  } catch (e) {
    fail(res, 404, e);
  }
});

export default router;
