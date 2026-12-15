import { Router } from 'express';
import { users, collaborationRequestsData } from '../data/index.js';
import { validateCoordinates } from '../helpers.js';

const router = Router();
const skillLevels = ['Beginner', 'Intermediate', 'Professional'];

function trimString(value) {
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
      name: [firstName, lastName].map(trimString).filter(Boolean).join(' ') || 'Musician',
      city: trimString(location.city),
      state: trimString(location.state),
      ...coordinates,
      instruments: Array.isArray(musicianProfile?.instruments)
        ? musicianProfile.instruments.map(trimString).filter(Boolean)
        : [],
      skillLevel: trimString(musicianProfile?.skillLevel)
    });
  }

  return markers;
}

router.get('/', async (req, res) => {
  try {
    const { instrument, genre, skillLevel, city } = req.query;
    const filters = {
      instrument: trimString(instrument),
      genre: trimString(genre),
      skillLevel: trimString(skillLevel),
      city: trimString(city)
    };
    // Future profile middleware can supply a recommendation-ready user here.
    const currentUser = res.locals.discoveryUser;
    const musicians = currentUser
      ? await users.getRecommendedMusicians(currentUser, filters)
      : await users.getMusiciansByFilters(filters);
    const markers = getMapMarkers(musicians);

    // Collaboration request visibility implemented by Pratiksha Dadhania.
    const musiciansWithRequestAccess = await Promise.all(
      musicians.map(async (musicians) => ({
        ...musicians,
        canSendRequest: Boolean(
          res.locals.user &&
          musicians._id !== res.locals.user.id &&
          await collaborationRequestsData.canContactForCollaboration(
            res.locals.user.id,
            musicians._id
          )
        )
      }))
    );

    res.render('discovery', {
      title: 'Discover Musicians',

      // Collaboration request visibility implemented by Pratiksha Dadhania.
      musicians: musiciansWithRequestAccess,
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
