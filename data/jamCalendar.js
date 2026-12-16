import { ObjectId } from 'mongodb';
import { getCollection } from '../config/mongoCollections.js';

const jamSessions = getCollection('jamSessions');

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const RSVP_LABELS = { pending: 'Invited', going: 'Going', maybe: 'Maybe', declined: 'Declined' };

function checkUserId(id) {
  if (typeof id !== 'string' || !/^[0-9a-fA-F]{24}$/.test(id.trim())) throw 'User id is not a valid id.';
  return new ObjectId(id.trim());
}

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function toDateString(date) {
  return date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1) + '-' + pad(date.getUTCDate());
}

function toMonthString(year, monthIndex) {
  const date = new Date(Date.UTC(year, monthIndex, 1));
  return date.getUTCFullYear() + '-' + pad(date.getUTCMonth() + 1);
}

export function todayString() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
}

export function checkMonth(month) {
  if (month === undefined || month === null || month === '') return todayString().slice(0, 7);
  if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month.trim())) {
    throw 'Month must look like YYYY-MM.';
  }
  month = month.trim();
  const year = Number(month.slice(0, 4));
  if (year < 2000 || year > 2100) throw 'Month must be between 2000 and 2100.';
  return month;
}

function eventFor(session, userId) {
  let status = 'hosting';
  let label = 'Hosting';
  if (session.hostId.toString() !== userId.toString()) {
    status = 'pending';
    for (let i = 0; i < session.attendees.length; i++) {
      if (session.attendees[i].userId.toString() === userId.toString()) status = session.attendees[i].rsvpStatus;
    }
    label = RSVP_LABELS[status] || 'Invited';
  }
  return {
    id: session._id.toString(),
    title: session.title,
    sessionType: session.sessionType,
    startTime: session.startTime,
    endTime: session.endTime,
    status: status,
    statusLabel: label
  };
}

export async function getMonthCalendar(userId, month) {
  userId = checkUserId(userId);
  month = checkMonth(month);

  const year = Number(month.slice(0, 4));
  const monthIndex = Number(month.slice(5, 7)) - 1;
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const gridStart = new Date(Date.UTC(year, monthIndex, 1 - firstOfMonth.getUTCDay()));
  const lastOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0));
  const gridEnd = new Date(Date.UTC(year, monthIndex + 1, 6 - lastOfMonth.getUTCDay()));

  const col = await jamSessions();
  const sessions = await col
    .find({
      date: { $gte: toDateString(gridStart), $lte: toDateString(gridEnd) },
      $or: [{ hostId: userId }, { 'attendees.userId': userId }]
    })
    .sort({ date: 1, startTime: 1 })
    .toArray();

  const byDate = {};
  let inMonthCount = 0;
  for (let i = 0; i < sessions.length; i++) {
    if (sessions[i].date.slice(0, 7) === month) inMonthCount++;
    const key = sessions[i].date;
    if (!byDate[key]) byDate[key] = [];
    byDate[key].push(eventFor(sessions[i], userId));
  }

  const today = todayString();
  const weeks = [];
  const cursor = new Date(gridStart.getTime());
  while (cursor.getTime() <= gridEnd.getTime()) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const date = toDateString(cursor);
      week.push({
        date: date,
        day: cursor.getUTCDate(),
        inMonth: cursor.getUTCMonth() === monthIndex,
        isToday: date === today,
        events: byDate[date] || []
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(week);
  }

  return {
    month: month,
    label: MONTH_NAMES[monthIndex] + ' ' + year,
    prevMonth: toMonthString(year, monthIndex - 1),
    nextMonth: toMonthString(year, monthIndex + 1),
    currentMonth: today.slice(0, 7),
    sessionCount: inMonthCount,
    weeks: weeks
  };
}