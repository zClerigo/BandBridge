import { Router } from 'express';
import { users } from '../data/index.js';

const router = Router();
const skillLevels = ['Beginner', 'Intermediate', 'Professional'];

function trimFilter(value) {
  return typeof value === 'string' ? value.trim() : '';
}

router.get('/', async (req, res) => {
  const filters = {
    instrument: trimFilter(req.query.instrument),
    genre: trimFilter(req.query.genre),
    skillLevel: trimFilter(req.query.skillLevel),
    city: trimFilter(req.query.city)
  };

  try {
    // Future profile middleware can supply a recommendation-ready user here.
    const currentUser = res.locals.discoveryUser;
    const musicians = currentUser
      ? await users.getRecommendedMusicians(currentUser, filters)
      : await users.getMusiciansByFilters(filters);
    res.render('discovery', {
      title: 'Discover Musicians',
      musicians,
      filters,
      hasActiveFilters: Object.values(filters).some(Boolean),
      skillLevels: skillLevels.map((level) => ({
        label: level,
        selected: level.toLowerCase() === filters.skillLevel.toLowerCase()
      }))
    });
  } catch (error) {
    console.error('Unable to load the Discovery page:', error);
    res.status(500).send('Musician results are temporarily unavailable.');
  }
});

export default router;
