import { Router } from 'express';
import { jamSessionsData, notificationsData } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();
router.use(requireAuthentication);

const RSVP_LABELS = { pending: 'No response yet', going: 'Going', maybe: 'Maybe', declined: 'Declined' };

function fail(res, status, e) {
  if (typeof e !== 'string') {
    console.error(e);
    e = 'Something went wrong. Please try again.';
    status = 500;
  }
  res.status(status).render('jamSessions/error', { title: 'Jam sessions', error: e });
}

function typeOptions(selected) {
  const options = [];
  for (let i = 0; i < jamSessionsData.SESSION_TYPES.length; i++) {
    const t = jamSessionsData.SESSION_TYPES[i];
    options.push({ value: t, selected: t === selected });
  }
  return options;
}

router.get('/', async (req, res) => {
  try {
    const userId = req.session.user.id;
    const sessions = await jamSessionsData.getSessionsForUser(userId);
    const rows = [];
    for (let i = 0; i < sessions.length; i++) {
      const s = sessions[i];
      let myRsvp = '';
      if (s.hostId.toString() !== userId) {
        for (let j = 0; j < s.attendees.length; j++) {
          if (s.attendees[j].userId.toString() === userId) myRsvp = RSVP_LABELS[s.attendees[j].rsvpStatus];
        }
      }
      rows.push({
        _id: s._id,
        title: s.title,
        sessionType: s.sessionType,
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        venueName: s.venueName,
        isHost: s.hostId.toString() === userId,
        myRsvp: myRsvp
      });
    }
    res.render('jamSessions/index', { title: 'Jam sessions', sessions: rows });
  } catch (e) {
    fail(res, 500, e);
  }
});

router.get('/new', (req, res) => {
  res.render('jamSessions/new', { title: 'New session', typeOptions: typeOptions('Jam Session'), form: {} });
});

router.post('/', async (req, res) => {
  const body = req.body || {};
  try {
    const id = await jamSessionsData.createSession(req.session.user.id, body);
    res.redirect(303, '/jam-sessions/' + id);
  } catch (e) {
    if (typeof e !== 'string') return fail(res, 500, e);
    res.status(400).render('jamSessions/new', {
      title: 'New session',
      error: e,
      typeOptions: typeOptions(body.sessionType),
      form: body
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const userId = req.session.user.id;
    const s = await jamSessionsData.getSessionForUser(req.params.id, userId);
    const names = await jamSessionsData.getNames(s);
    const isHost = s.hostId.toString() === userId;

    const attendees = [];
    const counts = { going: 0, maybe: 0, declined: 0, pending: 0, attended: 0 };
    let myRsvp = '';
    for (let i = 0; i < s.attendees.length; i++) {
      const a = s.attendees[i];
      const id = a.userId.toString();
      counts[a.rsvpStatus]++;
      if (a.attended === true) counts.attended++;
      if (id === userId) myRsvp = a.rsvpStatus;
      attendees.push({
        userId: id,
        name: names[id] || 'BandBridge user',
        rsvpLabel: RSVP_LABELS[a.rsvpStatus],
        attendedYes: a.attended === true,
        attendedNo: a.attended === false,
        attendedUnknown: a.attended === null
      });
    }

    const rsvpOptions = [];
    for (let i = 0; i < jamSessionsData.RSVP_STATUSES.length; i++) {
      const value = jamSessionsData.RSVP_STATUSES[i];
      rsvpOptions.push({ value: value, label: RSVP_LABELS[value], selected: value === myRsvp });
    }

    res.render('jamSessions/view', {
      title: s.title,
      s: s,
      hostName: names[s.hostId.toString()] || 'BandBridge user',
      isHost: isHost,
      attendees: attendees,
      counts: counts,
      rsvpOptions: rsvpOptions,
      myRsvpLabel: RSVP_LABELS[myRsvp] || '',
      error: req.query.error
    });
  } catch (e) {
    fail(res, 404, e);
  }
});

async function notifyAboutSession(req, recipientId, buildMessage) {
  try {
    const s = await jamSessionsData.getSessionById(req.params.id);
    const name = req.session.user.firstName + ' ' + req.session.user.lastName;
    await notificationsData.notify(recipientId || s.hostId, req.session.user.id, 'jam_session', buildMessage(s, name), s._id);
  } catch (e) {
    console.error('Unable to send jam session notification.', e);
  }
}

function backWithError(req, res, e) {
  if (typeof e !== 'string') return fail(res, 500, e);
  res.redirect(303, '/jam-sessions/' + req.params.id + '?error=' + encodeURIComponent(e));
}

router.post('/:id/invite', async (req, res) => {
  try {
    const inviteeId = await jamSessionsData.inviteByEmail(req.params.id, req.session.user.id, (req.body || {}).email);
    await notifyAboutSession(req, inviteeId, (s, name) => name + ' invited you to "' + s.title + '" on ' + s.date + '.');
    res.redirect(303, '/jam-sessions/' + req.params.id);
  } catch (e) {
    backWithError(req, res, e);
  }
});

router.post('/:id/attendees/:userId/remove', async (req, res) => {
  try {
    await jamSessionsData.removeAttendee(req.params.id, req.session.user.id, req.params.userId);
    res.redirect(303, '/jam-sessions/' + req.params.id);
  } catch (e) {
    backWithError(req, res, e);
  }
});

router.post('/:id/rsvp', async (req, res) => {
  try {
    const rsvpStatus = (req.body || {}).rsvpStatus;
    const changed = await jamSessionsData.setRsvp(req.params.id, req.session.user.id, rsvpStatus);
    if (changed) {
      await notifyAboutSession(req, null, (s, name) => name + ' RSVP\'d "' + RSVP_LABELS[rsvpStatus] + '" to "' + s.title + '".');
    }
    res.redirect(303, '/jam-sessions/' + req.params.id);
  } catch (e) {
    backWithError(req, res, e);
  }
});

router.post('/:id/attendees/:userId/attendance', async (req, res) => {
  try {
    await jamSessionsData.setAttendance(req.params.id, req.session.user.id, req.params.userId, (req.body || {}).attended);
    res.redirect(303, '/jam-sessions/' + req.params.id);
  } catch (e) {
    backWithError(req, res, e);
  }
});

router.post('/:id/delete', async (req, res) => {
  try {
    await jamSessionsData.deleteSession(req.params.id, req.session.user.id);
    res.redirect(303, '/jam-sessions');
  } catch (e) {
    backWithError(req, res, e);
  }
});

export default router;
