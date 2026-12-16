import { ObjectId } from 'mongodb';
import { getCollection, users } from '../config/mongoCollections.js';

const teachers = getCollection('teachers');

export const SKILL_LEVELS = ['Beginner', 'Intermediate', 'Professional'];
export const LESSON_FORMATS = ['In person', 'Online'];
export const STATE_CODES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');

let userIdIndex;

function ensureIndex(col) {
  if (!userIdIndex) {
    userIdIndex = col.createIndex({ userId: 1 }, { name: 'unique_teacher_user', unique: true }).catch((e) => {
      userIdIndex = undefined;
      throw e;
    });
  }
  return userIdIndex;
}

function checkId(id, name) {
  if (id instanceof ObjectId) return id;
  if (typeof id !== 'string') throw `${name} must be a string.`;
  id = id.trim();
  if (!/^[0-9a-fA-F]{24}$/.test(id)) throw `${name} is not a valid id.`;
  return new ObjectId(id);
}

function checkText(value, name, minLength, maxLength) {
  if (value === undefined || value === null) value = '';
  if (typeof value !== 'string') throw `${name} must be text.`;
  value = value.trim();
  if (value.length < minLength) {
    throw minLength === 1 ? `${name} is required.` : `${name} must be at least ${minLength} characters.`;
  }
  if (value.length > maxLength) throw `${name} must be ${maxLength} characters or fewer.`;
  return value;
}

function checkInstruments(value) {
  if (typeof value !== 'string') throw 'Instruments taught must be text.';
  const parts = value.split(',');
  const list = [];
  const seen = [];
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    if (item === '') continue;
    if (item.length > 50) throw 'Each instrument must be 50 characters or fewer.';
    if (seen.includes(item.toLowerCase())) continue;
    seen.push(item.toLowerCase());
    list.push(item);
  }
  if (list.length === 0) throw 'List at least one instrument you teach.';
  if (list.length > 10) throw 'List at most 10 instruments.';
  return list;
}

function checkChoices(selected, allowed, name) {
  if (!Array.isArray(selected)) throw `${name} must be a list.`;
  const list = [];
  for (let i = 0; i < allowed.length; i++) {
    if (selected.includes(allowed[i])) list.push(allowed[i]);
  }
  for (let i = 0; i < selected.length; i++) {
    if (!allowed.includes(selected[i])) throw `${name} contains an invalid choice.`;
  }
  if (list.length === 0) throw `Choose at least one option for ${name.toLowerCase()}.`;
  return list;
}

function checkRate(value) {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw 'Hourly rate must be a number.';
  value = value.trim();
  if (value === '') return null;
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(value)) throw 'Hourly rate must be a number like 40 or 42.50.';
  const rate = Number(value);
  if (rate > 1000) throw 'Hourly rate must be $1000 or less.';
  return rate;
}

function checkEmail(value) {
  const email = checkText(value, 'Contact email', 0, 254);
  if (email === '') return '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw 'Contact email is not a valid email address.';
  return email;
}

function checkPhone(value) {
  const phone = checkText(value, 'Contact phone', 0, 20);
  if (phone === '') return '';
  if (!/^[0-9()+\-.\s]+$/.test(phone)) throw 'Contact phone can only contain digits, spaces, and ( ) + - .';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) throw 'Contact phone must have between 7 and 15 digits.';
  return phone;
}

function checkState(value) {
  const state = checkText(value, 'State', 1, 2).toUpperCase();
  if (!STATE_CODES.includes(state)) throw 'Enter a valid two-letter US state abbreviation.';
  return state;
}

export function checkTeacherInput(input) {
  if (!input || typeof input !== 'object') throw 'Teacher details are required.';
  return {
    instruments: checkInstruments(input.instruments),
    skillLevels: checkChoices(input.skillLevels, SKILL_LEVELS, 'Skill levels taught'),
    lessonFormats: checkChoices(input.lessonFormats, LESSON_FORMATS, 'Lesson formats'),
    description: checkText(input.description, 'Lesson description', 20, 2000),
    hourlyRate: checkRate(input.hourlyRate),
    contactEmail: checkEmail(input.contactEmail),
    contactPhone: checkPhone(input.contactPhone),
    location: {
      city: checkText(input.city, 'City', 1, 100),
      state: checkState(input.state)
    }
  };
}

export async function getTeacherByUserId(userId) {
  userId = checkId(userId, 'User id');
  const col = await teachers();
  return await col.findOne({ userId: userId });
}

export async function saveTeacherProfile(userId, input) {
  userId = checkId(userId, 'User id');
  const clean = checkTeacherInput(input);

  const userCol = await users();
  const account = await userCol.findOne({ _id: userId }, { projection: { _id: 1 } });
  if (!account) throw 'User not found.';

  const col = await teachers();
  await ensureIndex(col);
  const now = new Date();
  clean.updatedAt = now;
  const update = { $set: clean, $setOnInsert: { createdAt: now } };
  try {
    await col.updateOne({ userId: userId }, update, { upsert: true });
  } catch (e) {
    if (e && e.code === 11000) {
      await col.updateOne({ userId: userId }, update);
    } else {
      throw e;
    }
  }
  return await col.findOne({ userId: userId });
}

export async function deleteTeacherProfile(userId) {
  userId = checkId(userId, 'User id');
  const col = await teachers();
  const result = await col.deleteOne({ userId: userId });
  if (result.deletedCount === 0) throw 'You do not have a teacher profile.';
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function exact(text) {
  return { $regex: '^' + escapeRegex(text) + '$', $options: 'i' };
}

export function checkSearchFilters(query) {
  query = query || {};
  const filters = { instrument: '', skillLevel: '', lessonFormat: '', city: '', state: '' };
  if (typeof query.instrument === 'string') filters.instrument = query.instrument.trim().slice(0, 50);
  if (typeof query.city === 'string') filters.city = query.city.trim().slice(0, 100);
  if (typeof query.skillLevel === 'string' && SKILL_LEVELS.includes(query.skillLevel)) filters.skillLevel = query.skillLevel;
  if (typeof query.lessonFormat === 'string' && LESSON_FORMATS.includes(query.lessonFormat)) filters.lessonFormat = query.lessonFormat;
  if (typeof query.state === 'string' && STATE_CODES.includes(query.state.trim().toUpperCase())) {
    filters.state = query.state.trim().toUpperCase();
  }
  return filters;
}

function sameText(a, b) {
  return typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase();
}

function proximity(teacherLocation, viewerLocation) {
  if (!viewerLocation) return { rank: 2, label: '' };
  if (sameText(teacherLocation.state, viewerLocation.state)) {
    if (sameText(teacherLocation.city, viewerLocation.city)) return { rank: 0, label: 'In your city' };
    return { rank: 1, label: 'In your state' };
  }
  return { rank: 2, label: '' };
}

export async function searchTeachers(filters, viewerLocation) {
  const query = {};
  if (filters.instrument) query.instruments = exact(filters.instrument);
  if (filters.skillLevel) query.skillLevels = filters.skillLevel;
  if (filters.lessonFormat) query.lessonFormats = filters.lessonFormat;
  if (filters.city) query['location.city'] = exact(filters.city);
  if (filters.state) query['location.state'] = filters.state;

  const col = await teachers();
  const found = await col.find(query).limit(200).toArray();
  if (found.length === 0) return [];

  const ids = [];
  for (let i = 0; i < found.length; i++) ids.push(found[i].userId);
  const userCol = await users();
  const accounts = await userCol.find({ _id: { $in: ids } }, { projection: { firstName: 1, lastName: 1 } }).toArray();
  const names = {};
  for (let i = 0; i < accounts.length; i++) {
    names[accounts[i]._id.toString()] = accounts[i].firstName + ' ' + accounts[i].lastName;
  }

  const results = [];
  for (let i = 0; i < found.length; i++) {
    const t = found[i];
    const id = t.userId.toString();
    if (!names[id]) continue;
    const near = proximity(t.location, viewerLocation);
    results.push({
      userId: id,
      name: names[id],
      instruments: t.instruments,
      skillLevels: t.skillLevels,
      lessonFormats: t.lessonFormats,
      hourlyRate: t.hourlyRate,
      location: t.location,
      proximityRank: near.rank,
      proximityLabel: near.label
    });
  }

  results.sort((a, b) => {
    if (a.proximityRank !== b.proximityRank) return a.proximityRank - b.proximityRank;
    return a.name.localeCompare(b.name);
  });
  return results;
}