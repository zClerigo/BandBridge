import { Router } from 'express';
import { jamCalendarData } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();
router.use(requireAuthentication);

function inRange(month) {
  try {
    jamCalendarData.checkMonth(month);
    return true;
  } catch (e) {
    return false;
  }
}

async function buildCalendar(req) {
  const calendar = await jamCalendarData.getMonthCalendar(req.session.user.id, req.query.month);
  calendar.hasPrev = inRange(calendar.prevMonth);
  calendar.hasNext = inRange(calendar.nextMonth);
  calendar.isCurrentMonth = calendar.month === calendar.currentMonth;
  calendar.countLabel = calendar.sessionCount + (calendar.sessionCount === 1 ? ' session' : ' sessions') + ' in ' + calendar.label;
  return calendar;
}

router.get('/', async (req, res) => {
  try {
    const calendar = await buildCalendar(req);
    res.render('jamSessions/calendar', {
      title: 'Jam session calendar',
      calendar: calendar,
      weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    });
  } catch (e) {
    if (typeof e !== 'string') {
      console.error(e);
      return res.status(500).render('jamSessions/error', { title: 'Jam sessions', error: 'The calendar is temporarily unavailable.' });
    }
    res.status(400).render('jamSessions/error', { title: 'Jam sessions', error: e });
  }
});

router.get('/data', async (req, res) => {
  try {
    res.json(await buildCalendar(req));
  } catch (e) {
    if (typeof e !== 'string') {
      console.error(e);
      return res.status(500).json({ error: 'The calendar is temporarily unavailable.' });
    }
    res.status(400).json({ error: e });
  }
});

export default router;