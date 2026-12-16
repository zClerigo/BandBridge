import { Router } from 'express';
import { profilesData, users, userSafety } from '../data/index.js';
import { validateCoordinates } from '../helpers.js';

const router = Router();
const objectIdPattern = /^[\da-f]{24}$/i;

function trimString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function discoveryUrl(filters, isRecommended = false) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  if (isRecommended) params.set('mode', 'recommended');
  const query = params.toString();
  return query ? `/discovery?${query}` : '/discovery';
}

async function getRecommendations(viewerId, filters) {
  const { _id, location, matchingPreferences, musicianProfile } = await profilesData.getUserById(viewerId);
  return users.getRecommendedMusicians({
    _id,
    location,
    matchingPreferences: {
      preferredInstruments: matchingPreferences?.preferredInstruments ?? [],
      preferredGenres: matchingPreferences?.preferredGenres ?? [],
      preferredSkillLevels: matchingPreferences?.preferredSkillLevels ?? [],
      preferredCities: matchingPreferences?.preferredCities ?? []
    },
    musicianProfile: {
      collaborationGoals: musicianProfile?.collaborationGoals ?? [],
      availability: musicianProfile?.availability ?? []
    }
  }, filters);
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
    const { instrument, genre, skillLevel, city, mode } = req.query;
    const filters = {
      instrument: trimString(instrument),
      genre: trimString(genre),
      skillLevel: trimString(skillLevel),
      city: trimString(city)
    };
    const viewerId = res.locals.user?.id;
    const canRecommend = typeof viewerId === 'string' && objectIdPattern.test(viewerId);
    const isRecommended = canRecommend && mode === 'recommended';
    const musicians = isRecommended
      ? await getRecommendations(viewerId, filters)
      : await users.getMusiciansByFilters(filters);
    const markers = getMapMarkers(musicians);
    const contactIds = canRecommend
      ? await userSafety.getUnblockedContactIds(viewerId, musicians.map(({ _id }) => _id)
        .filter((id) => objectIdPattern.test(id) && id.toLowerCase() !== viewerId.toLowerCase()))
      : new Set();
    res.render('discovery', {
      title: 'Discover Musicians',
      musicians: musicians.map((musician) => ({
        ...musician,
        profileUrl: objectIdPattern.test(musician._id) ? `/profile/${musician._id}` : null,
        canMessage: contactIds.has(musician._id.toLowerCase()),
        // Collaboration request visibility implemented by Pratiksha Dadhania.
        canSendRequest: contactIds.has(musician._id.toLowerCase())
      })),
      showDiscoveryMap: true,
      mapData: JSON.stringify(markers),
      hasMapMarkers: markers.length > 0,
      canRecommend,
      isRecommended,
      allMusiciansUrl: discoveryUrl(filters),
      recommendedUrl: discoveryUrl(filters, true),
      clearFiltersUrl: discoveryUrl({}, isRecommended),
      filters,
      hasActiveFilters: Object.values(filters).some(Boolean),
      skillLevels: profilesData.SKILL_LEVELS.map((level) => ({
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
