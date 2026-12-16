import { Router } from 'express';
import { profilesData, postsData, teachersData, userSafety } from '../data/index.js';
import { SKILL_LEVELS, DAYS } from '../data/profiles.js';
import { isUsStateCode, optionalString, optionalUrl, parseList } from '../helpers.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function currentUserId(req) {
  return req.session.user ? req.session.user.id : '';
}

function fail(res, status, e) {
  if (typeof e === 'string') {
    return res.status(status).render('error', { title: 'Error', error: e });
  }
  if (e && e.status >= 400 && e.status < 500) {
    return res.status(e.status).render('error', { title: 'Error', error: e.message });
  }
  console.error(e);
  res.status(500).render('error', { title: 'Error', error: 'Something went wrong. Please try again.' });
}

function validateFormBody(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw 'Submit the form with a valid request body.';
  }
  return body;
}

function withDefaults(user) {
  const p = user.musicianProfile || {};
  const fav = p.favorites || {};
  user.location = user.location || { city: '', state: '' };
  user.musicianProfile = {
    profilePicture: p.profilePicture || '',
    bio: p.bio || '',
    instruments: p.instruments || [],
    skillLevel: p.skillLevel || '',
    genres: p.genres || [],
    interests: p.interests || [],
    equipment: p.equipment || [],
    availability: p.availability || [],
    availabilityNotes: p.availabilityNotes || '',
    collaborationGoals: p.collaborationGoals || [],
    favorites: { albums: fav.albums || [], songs: fav.songs || [], artists: fav.artists || [] }
  };
  return user;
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
    if (!TIME_PATTERN.test(startTime) || !TIME_PATTERN.test(endTime)) {
      throw `${day} needs a start and end time.`;
    }
    if (startTime >= endTime) throw `${day}: end time must be after start time.`;
    result.push({ day: day, startTime: startTime, endTime: endTime });
  }
  return result;
}

function getMatchingPreferences(user) {
  const m = user.matchingPreferences || {};
  return {
    preferredInstruments: m.preferredInstruments || [],
    preferredGenres: m.preferredGenres || [],
    preferredSkillLevels: m.preferredSkillLevels || [],
    preferredCities: m.preferredCities || []
  };
}

function parseProfileForm(body) {
  const skillLevel = optionalString(body.skillLevel, 'Skill level', 20);
  if (skillLevel !== '' && !SKILL_LEVELS.includes(skillLevel)) {
    throw 'Skill level must be Beginner, Intermediate, or Professional.';
  }
  const location = {
    city: optionalString(body.city, 'City', 100),
    state: optionalString(body.state, 'State', 2).toUpperCase()
  };
  if (location.state && !isUsStateCode(location.state)) {
    throw 'Enter a valid two-letter US state abbreviation.';
  }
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

router.get('/', requireAuthentication, (req, res) => {
  res.redirect('/profile/' + currentUserId(req));
});

router.get('/edit', requireAuthentication, async (req, res) => {
  try {
    const user = withDefaults(await profilesData.getUserById(currentUserId(req)));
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
      profileUser: user,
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

router.post('/edit', requireAuthentication, async (req, res) => {
  try {
    const form = parseProfileForm(validateFormBody(req.body));
    await profilesData.updateProfile(currentUserId(req), form.location.city, form.location.state, form.profile, form.matchingPreferences);
    res.redirect('/profile');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.post('/posts', requireAuthentication, async (req, res) => {
  try {
    const { content, mediaUrl } = validateFormBody(req.body);
    await postsData.createNewPost(currentUserId(req), content, mediaUrl);
    res.redirect('/profile');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.post('/posts/:postId/delete', requireAuthentication, async (req, res) => {
  try {
    await postsData.deleteExistingPost(req.params.postId, currentUserId(req));
    res.redirect('/profile');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.get('/:id', async (req, res) => {
  try {
    const user = withDefaults(await profilesData.getUserById(req.params.id));
    const posts = await postsData.findPostsByAuthor(req.params.id);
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
    const profileId = user._id.toString();
    const viewerId = res.locals.user?.id;
    const isOwner = profileId === viewerId;
    let contact;
    if (viewerId && !isOwner) {
      const state = await userSafety.getBlockState(viewerId, profileId, { allowMissingActor: true });
      if (state) {
        const { hasBlocked, isBlocked } = state;
        const blockStatus = hasBlocked ? 'blocked' : 'unblocked';
        contact = { hasBlocked, canMessage: !isBlocked };
        const feedback = req.session.profileBlockFeedback;
        if (feedback?.profileId === profileId) {
          delete req.session.profileBlockFeedback;
          if (feedback.status === blockStatus) contact.feedback = `User ${blockStatus}.`;
        }
      } else {
        res.locals.user = null;
        delete res.locals.accountName;
      }
    }
    let teacher = null;
    try {
      teacher = await teachersData.getTeacherByUserId(profileId);
    } catch (e) {
      console.error('Unable to load teacher information for profile.', e);
    }
    res.render('profile', {
      title: user.firstName + ' ' + user.lastName,
      isTeacher: !!teacher,
      profileUser: user,
      p: p,
      posts: posts,
      m: isOwner ? getMatchingPreferences(user) : null,
      isOwner,
      contact,
      hasFavorites: fav.albums.length > 0 || fav.songs.length > 0 || fav.artists.length > 0,
      availabilitySummary: availabilitySummary
    });
  } catch (e) {
    fail(res, 404, e);
  }
});

export default router;
