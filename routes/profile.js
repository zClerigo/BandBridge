import { Router } from 'express';
import { usersData, postsData } from '../data/index.js';
import { SKILL_LEVELS, DAYS } from '../data/users.js';
import { optionalString, optionalUrl, parseList } from '../helpers.js';

const router = Router();

// stub authhh CHANGE LATER
function requireLogin(req, res, next) {
  if (!req.session.userId) {
    return res.status(401).render('error', { title: 'Sign in', error: 'You need to be signed in.' });
  }
  next();
}

function fail(res, status, e) {
  const message = typeof e === 'string' ? e : e.message;
  res.status(status).render('error', { title: 'Error', error: message });
}

function availabilityRows(availability) {
  const rows = [];
  for (let i = 0; i < DAYS.length; i++) {
    const row = { day: DAYS[i], checked: false, startTime: '09:00', endTime: '17:00' };
    for (let j = 0; j < availability.length; j++) {
      if (availability[j].day === DAYS[i]) {
        row.checked = true;
        row.startTime = availability[j].startTime;
        row.endTime = availability[j].endTime;
      }
    }
    rows.push(row);
  }
  return rows;
}

function parseAvailability(body) {
  const result = [];
  for (let i = 0; i < DAYS.length; i++) {
    const day = DAYS[i];
    if (!body['avail_' + day]) continue;
    const startTime = optionalString(body['start_' + day], day + ' start', 5);
    const endTime = optionalString(body['end_' + day], day + ' end', 5);
    if (!/^\d\d:\d\d$/.test(startTime) || !/^\d\d:\d\d$/.test(endTime)) {
      throw `${day} needs a start and end time.`;
    }
    if (startTime >= endTime) throw `${day}: end time must be after start time.`;
    result.push({ day: day, startTime: startTime, endTime: endTime });
  }
  return result;
}

// Users created before matching preferences existed won't have this field.
function getMatchingPreferences(user) {
  if (user.matchingPreferences) return user.matchingPreferences;
  return { preferredInstruments: [], preferredGenres: [], preferredSkillLevels: [], preferredCities: [] };
}

// Builds { location, profile, matchingPreferences } from the submitted form, throwing a string if invalid.
function parseProfileForm(body) {
  const skillLevel = optionalString(body.skillLevel, 'Skill level', 20);
  if (skillLevel !== '' && !SKILL_LEVELS.includes(skillLevel)) {
    throw 'Skill level must be Beginner, Intermediate, or Professional.';
  }
  const location = {
    city: optionalString(body.city, 'City', 100),
    state: optionalString(body.state, 'State', 50)
  };
  const profile = {
    profilePicture: optionalUrl(body.profilePicture, 'Profile picture URL'),
    bio: optionalString(body.bio, 'Bio', 1000),
    instruments: parseList(body.instruments),
    skillLevel: skillLevel,
    genres: parseList(body.genres),
    interests: parseList(body.interests),
    equipment: parseList(body.equipment),
    availability: parseAvailability(body),
    availabilityNotes: optionalString(body.availabilityNotes, 'Availability notes', 500),
    collaborationGoals: parseList(body.collaborationGoals),
    favorites: {
      albums: parseList(body.favAlbums, '\n', 5),
      songs: parseList(body.favSongs, '\n', 5),
      artists: parseList(body.favArtists, '\n', 5)
    }
  };
  const preferredSkillLevels = [];
  for (let i = 0; i < SKILL_LEVELS.length; i++) {
    if (body['prefSkill_' + SKILL_LEVELS[i]]) preferredSkillLevels.push(SKILL_LEVELS[i]);
  }
  const matchingPreferences = {
    preferredInstruments: parseList(body.prefInstruments),
    preferredGenres: parseList(body.prefGenres),
    preferredSkillLevels: preferredSkillLevels,
    preferredCities: parseList(body.prefCities)
  };
  return { location: location, profile: profile, matchingPreferences: matchingPreferences };
}


router.get('/', requireLogin, (req, res) => {
  res.redirect('/profile/' + req.session.userId);
});

router.get('/edit', requireLogin, async (req, res) => {
  try {
    const user = await usersData.getUserById(req.session.userId);
    const p = user.musicianProfile;
    const skillOptions = [];
    for (let i = 0; i < SKILL_LEVELS.length; i++) {
      skillOptions.push({ level: SKILL_LEVELS[i], selected: SKILL_LEVELS[i] === p.skillLevel });
    }
    const m = getMatchingPreferences(user);
    const prefSkillOptions = [];
    for (let i = 0; i < SKILL_LEVELS.length; i++) {
      prefSkillOptions.push({ level: SKILL_LEVELS[i], checked: m.preferredSkillLevels.includes(SKILL_LEVELS[i]) });
    }
    res.render('editProfile', {
      title: 'Edit profile',
      user: user,
      p: p,
      skillOptions: skillOptions,
      prefSkillOptions: prefSkillOptions,
      days: availabilityRows(p.availability),
      lists: {
        instruments: p.instruments.join(', '),
        genres: p.genres.join(', '),
        interests: p.interests.join(', '),
        equipment: p.equipment.join(', '),
        collaborationGoals: p.collaborationGoals.join(', '),
        favAlbums: p.favorites.albums.join('\n'),
        favSongs: p.favorites.songs.join('\n'),
        favArtists: p.favorites.artists.join('\n'),
        prefInstruments: m.preferredInstruments.join(', '),
        prefGenres: m.preferredGenres.join(', '),
        prefCities: m.preferredCities.join(', ')
      }
    });
  } catch (e) {
    fail(res, 404, e);
  }
});

router.post('/edit', requireLogin, async (req, res) => {
  try {
    const form = parseProfileForm(req.body);
    await usersData.updateProfile(req.session.userId, form.location, form.profile, form.matchingPreferences);
    res.redirect('/profile');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.post('/posts', requireLogin, async (req, res) => {
  try {
    await postsData.createPost(req.session.userId, req.body.content, req.body.mediaUrl);
    res.redirect('/profile');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.get('/posts/:postId/edit', requireLogin, async (req, res) => {
  try {
    const post = await postsData.getPostById(req.params.postId);
    if (post.authorId.toString() !== req.session.userId.toString()) {
      return fail(res, 403, 'Not your post.');
    }
    res.render('editPost', { title: 'Edit post', post: post });
  } catch (e) {
    fail(res, 404, e);
  }
});

router.post('/posts/:postId/edit', requireLogin, async (req, res) => {
  try {
    await postsData.updatePost(req.params.postId, req.session.userId, req.body.content, req.body.mediaUrl);
    res.redirect('/profile');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.post('/posts/:postId/delete', requireLogin, async (req, res) => {
  try {
    await postsData.deletePost(req.params.postId, req.session.userId);
    res.redirect('/profile');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const user = await usersData.getUserById(req.params.id);
    const posts = await postsData.getPostsByAuthor(req.params.id);
    const p = user.musicianProfile;
    const fav = p.favorites;

    let hasWeekday = false;
    let hasWeekend = false;
    for (let i = 0; i < p.availability.length; i++) {
      const day = p.availability[i].day;
      if (day === 'Saturday' || day === 'Sunday') hasWeekend = true;
      else hasWeekday = true;
    }
    let availabilitySummary = '';
    if (hasWeekday && hasWeekend) availabilitySummary = 'Weekdays & Weekends';
    else if (hasWeekday) availabilitySummary = 'Weekdays';
    else if (hasWeekend) availabilitySummary = 'Weekends';

    res.render('profile', {
      title: user.firstName + ' ' + user.lastName,
      user: user,
      p: p,
      posts: posts,
      m: getMatchingPreferences(user),
      isOwner: !!req.session.userId && user._id.toString() === req.session.userId.toString(),
      hasFavorites: fav.albums.length > 0 || fav.songs.length > 0 || fav.artists.length > 0,
      availabilitySummary: availabilitySummary
    });
  } catch (e) {
    fail(res, 404, e);
  }
});

export default router;