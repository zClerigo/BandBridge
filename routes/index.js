import discoveryRoutes from './discovery.js';
import registerRoutes, { handleRegistrationBodyError } from './register.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/discovery', discoveryRoutes);
  app.use('/register', registerRoutes, handleRegistrationBodyError);
}
