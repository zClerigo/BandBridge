import discoveryRoutes from './discovery.js';
import loginRoutes, { handleLoginBodyError, logout } from './login.js';
import registerRoutes, { handleRegistrationBodyError } from './register.js';

// Collaboration requests router imported by Pratiksha Dadhania.
import collaborationRequestsRouter from './collaborationRequests.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/discovery', discoveryRoutes);
  app.use('/register', registerRoutes, handleRegistrationBodyError);
  app.use('/login', loginRoutes, handleLoginBodyError);
  app.post('/logout', logout);

  // Collaboration requests routes registered by Pratiksha Dadhania.
  app.use('/collaboration-requests', collaborationRequestsRouter);
}