import discoveryRoutes from './discovery.js';
// Posts router imported by Pratiksha Dadhania.
import postsRouter from './posts.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/discovery', discoveryRoutes);
  app.use('/posts', postsRouter);
}


