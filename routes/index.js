import discoveryRoutes from './discovery.js';
import loginRoutes, { handleLoginBodyError, logout } from './login.js';
import registerRoutes, { handleRegistrationBodyError } from './register.js';

// Posts router imported by Pratiksha Dadhania.
import postsRouter, { handlePostsError } from './posts.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/discovery', discoveryRoutes);
  app.use('/register', registerRoutes, handleRegistrationBodyError);
  app.use('/login', loginRoutes, handleLoginBodyError);
  app.post('/logout', logout);

  app.use('/posts', postsRouter, handlePostsError);
}
