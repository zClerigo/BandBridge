import discoveryRoutes from './discovery.js';

// Collaboration requests router imported by Pratiksha Dadhania.
import collaborationRequestsRouter from './collaborationRequests.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/discovery', discoveryRoutes);

  // Collaboration requests routes registered by Pratiksha Dadhania.
  app.use('/collaboration-requests', collaborationRequestsRouter);
}
