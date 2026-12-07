import { Router } from 'express';
import { users } from '../data/index.js';

const router = Router();

router.get('/', async (_req, res) => {
  try {
    const musicians = await users.getAllMusicians();
    res.render('discovery', { title: 'Discover Musicians', musicians });
  } catch (error) {
    console.error('Unable to load the Discovery page:', error);
    res.status(500).send('Musician results are temporarily unavailable.');
  }
});

export default router;
