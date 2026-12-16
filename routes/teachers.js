import { Router } from 'express';
import { teachersData, profilesData, userSafety } from '../data/index.js';
import { requireAuthentication } from '../middleware/authentication.js';

const router = Router();

function currentUserId(req) {
  return req.session.user ? req.session.user.id : '';
}

function fail(res, status, e) {
  if (typeof e !== 'string') {
    console.error(e);
    e = 'Teacher pages are temporarily unavailable. Please try again.';
    status = 500;
  }
  res.status(status).render('teachers/error', { title: 'Music teachers', error: e });
}

function checkboxOptions(allowed, selected, prefix) {
  const options = [];
  for (let i = 0; i < allowed.length; i++) {
    options.push({
      value: allowed[i],
      name: prefix + allowed[i].replace(/\s+/g, ''),
      id: prefix + allowed[i].replace(/\s+/g, ''),
      checked: selected.includes(allowed[i])
    });
  }
  return options;
}

function selectOptions(allowed, selected) {
  const options = [];
  for (let i = 0; i < allowed.length; i++) {
    options.push({ value: allowed[i], selected: allowed[i] === selected });
  }
  return options;
}

function readCheckboxes(body, allowed, prefix) {
  const selected = [];
  for (let i = 0; i < allowed.length; i++) {
    if (body[prefix + allowed[i].replace(/\s+/g, '')]) selected.push(allowed[i]);
  }
  return selected;
}

function formInput(body) {
  return {
    instruments: body.instruments,
    skillLevels: readCheckboxes(body, teachersData.SKILL_LEVELS, 'skill_'),
    lessonFormats: readCheckboxes(body, teachersData.LESSON_FORMATS, 'format_'),
    description: body.description,
    hourlyRate: body.hourlyRate,
    contactEmail: body.contactEmail,
    contactPhone: body.contactPhone,
    city: body.city,
    state: body.state
  };
}

function renderForm(res, status, form, isNew, error) {
  res.status(status).render('teachers/edit', {
    title: isNew ? 'Become a teacher' : 'Edit teacher profile',
    isNew: isNew,
    error: error,
    form: form,
    skillOptions: checkboxOptions(teachersData.SKILL_LEVELS, form.skillLevels, 'skill_'),
    formatOptions: checkboxOptions(teachersData.LESSON_FORMATS, form.lessonFormats, 'format_')
  });
}

function formatRate(rate) {
  if (rate === null || rate === undefined) return '';
  return Number.isInteger(rate) ? '$' + rate : '$' + rate.toFixed(2);
}

router.get('/', async (req, res) => {
  try {
    const filters = teachersData.checkSearchFilters(req.query);
    let viewerLocation = null;
    const viewerId = currentUserId(req);
    if (viewerId) {
      try {
        const viewer = await profilesData.getUserById(viewerId);
        viewerLocation = viewer.location || null;
      } catch (e) {
        viewerLocation = null;
      }
    }

    let results = await teachersData.searchTeachers(filters, viewerLocation);
    if (viewerId && results.length > 0) {
      const otherIds = [];
      for (let i = 0; i < results.length; i++) {
        if (results[i].userId !== viewerId) otherIds.push(results[i].userId);
      }
      const allowed = await userSafety.getUnblockedContactIds(viewerId, otherIds);
      const visible = [];
      for (let i = 0; i < results.length; i++) {
        if (results[i].userId === viewerId || allowed.has(results[i].userId)) visible.push(results[i]);
      }
      results = visible;
    }

    for (let i = 0; i < results.length; i++) {
      results[i].rateLabel = formatRate(results[i].hourlyRate);
    }

    let myTeacher = null;
    if (viewerId) myTeacher = await teachersData.getTeacherByUserId(viewerId);

    res.render('teachers/index', {
      title: 'Find a music teacher',
      filters: filters,
      skillOptions: selectOptions(teachersData.SKILL_LEVELS, filters.skillLevel),
      formatOptions: selectOptions(teachersData.LESSON_FORMATS, filters.lessonFormat),
      teachers: results,
      hasFilters: !!(filters.instrument || filters.skillLevel || filters.lessonFormat || filters.city || filters.state),
      isSignedIn: !!viewerId,
      hasTeacherProfile: !!myTeacher,
      viewerId: viewerId
    });
  } catch (e) {
    fail(res, 500, e);
  }
});

router.get('/me', requireAuthentication, async (req, res) => {
  try {
    const mine = await teachersData.getTeacherByUserId(currentUserId(req));
    if (mine) return res.redirect('/teachers/' + currentUserId(req));
    res.redirect('/teachers/me/edit');
  } catch (e) {
    fail(res, 500, e);
  }
});

router.get('/me/edit', requireAuthentication, async (req, res) => {
  try {
    const userId = currentUserId(req);
    const mine = await teachersData.getTeacherByUserId(userId);
    if (mine) {
      return renderForm(res, 200, {
        instruments: mine.instruments.join(', '),
        skillLevels: mine.skillLevels,
        lessonFormats: mine.lessonFormats,
        description: mine.description,
        hourlyRate: mine.hourlyRate === null ? '' : String(mine.hourlyRate),
        contactEmail: mine.contactEmail,
        contactPhone: mine.contactPhone,
        city: mine.location.city,
        state: mine.location.state
      }, false);
    }

    const user = await profilesData.getUserById(userId);
    const profile = user.musicianProfile || {};
    const location = user.location || {};
    renderForm(res, 200, {
      instruments: Array.isArray(profile.instruments) ? profile.instruments.join(', ') : '',
      skillLevels: [],
      lessonFormats: [],
      description: '',
      hourlyRate: '',
      contactEmail: '',
      contactPhone: '',
      city: location.city || '',
      state: location.state || ''
    }, true);
  } catch (e) {
    fail(res, 404, e);
  }
});

router.post('/me', requireAuthentication, async (req, res) => {
  const body = req.body || {};
  const input = formInput(body);
  try {
    await teachersData.saveTeacherProfile(currentUserId(req), input);
    res.redirect(303, '/teachers/' + currentUserId(req));
  } catch (e) {
    if (typeof e !== 'string') return fail(res, 500, e);
    let isNew = true;
    try {
      isNew = !(await teachersData.getTeacherByUserId(currentUserId(req)));
    } catch (lookupError) {
      isNew = true;
    }
    renderForm(res, 400, {
      instruments: typeof input.instruments === 'string' ? input.instruments : '',
      skillLevels: input.skillLevels,
      lessonFormats: input.lessonFormats,
      description: typeof input.description === 'string' ? input.description : '',
      hourlyRate: typeof input.hourlyRate === 'string' ? input.hourlyRate : '',
      contactEmail: typeof input.contactEmail === 'string' ? input.contactEmail : '',
      contactPhone: typeof input.contactPhone === 'string' ? input.contactPhone : '',
      city: typeof input.city === 'string' ? input.city : '',
      state: typeof input.state === 'string' ? input.state : ''
    }, isNew, e);
  }
});

router.post('/me/delete', requireAuthentication, async (req, res) => {
  try {
    await teachersData.deleteTeacherProfile(currentUserId(req));
    res.redirect(303, '/teachers');
  } catch (e) {
    fail(res, 400, e);
  }
});

router.get('/:userId', async (req, res) => {
  try {
    if (!/^[0-9a-fA-F]{24}$/.test(req.params.userId)) throw 'Teacher not found.';
    const teacher = await teachersData.getTeacherByUserId(req.params.userId);
    if (!teacher) throw 'Teacher not found.';
    const profileId = teacher.userId.toString();
    const viewerId = currentUserId(req);
    const isOwner = profileId === viewerId;

    let canMessage = false;
    if (viewerId && !isOwner) {
      if (await userSafety.isBlockedBetween(viewerId, profileId)) throw 'Teacher not found.';
      canMessage = true;
    }

    const user = await profilesData.getUserById(profileId);
    res.render('teachers/view', {
      title: user.firstName + ' ' + user.lastName + ' – Music teacher',
      teacher: teacher,
      name: user.firstName + ' ' + user.lastName,
      profileId: profileId,
      rateLabel: formatRate(teacher.hourlyRate),
      isOwner: isOwner,
      isSignedIn: !!viewerId,
      canMessage: canMessage
    });
  } catch (e) {
    fail(res, 404, e);
  }
});

export default router;