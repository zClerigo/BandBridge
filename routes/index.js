import discoveryRoutes from './discovery.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/discovery', discoveryRoutes);
}
