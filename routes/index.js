import profileRoutes from './profile.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/profile', profileRoutes);

  // STUB AUTHHH
  app.get('/dev-login/:id', (req, res) => {
    req.session.userId = req.params.id;
    res.redirect('/profile');
  });
}