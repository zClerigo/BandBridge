import { Router } from 'express';
import { users } from '../data/index.js';
import { validateCoordinates } from '../helpers.js';

const router = Router();
const skillLevels = ['Beginner', 'Intermediate', 'Professional'];

function trimFilter(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function getMapMarkers(musicians) {
  const markers = [];
  for (const { _id, firstName, lastName, location, musicianProfile } of musicians) {
    let coordinates;
    try {
      coordinates = validateCoordinates(location?.latitude, location?.longitude);
    } catch (error) {
      if (error instanceof TypeError || error instanceof RangeError) continue;
      throw error;
    }

    markers.push({
      id: _id,
      name: [firstName, lastName].map(trimFilter).filter(Boolean).join(' ') || 'Musician',
      city: trimFilter(location.city),
      state: trimFilter(location.state),
      ...coordinates,
      instruments: Array.isArray(musicianProfile?.instruments)
        ? musicianProfile.instruments.map(trimFilter).filter(Boolean)
        : [],
      skillLevel: trimFilter(musicianProfile?.skillLevel)
    });
  }

  return markers;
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
    const markers = getMapMarkers(musicians);
    res.render('discovery', {
      title: 'Discover Musicians',
      musicians,
      showDiscoveryMap: true,
      mapData: JSON.stringify(markers),
      hasMapMarkers: markers.length > 0,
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
