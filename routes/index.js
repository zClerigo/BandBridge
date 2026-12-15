import discoveryRoutes from './discovery.js';
import loginRoutes, { handleLoginBodyError, logout } from './login.js';
import registerRoutes, { handleRegistrationBodyError } from './register.js';
import postsRouter, { handlePostsError } from './posts.js';
import userSafetyRoutes, { handleUserSafetyRequestError, showBlockedUsers } from './userSafety.js';
import { requireAuthentication } from '../middleware/authentication.js';

// Collaboration requests router imported by Pratiksha Dadhania.
import collaborationRequestsRouter, {
  handleCollaborationRequestBodyError
} from './collaborationRequests.js';

export default function configureRoutes(app) {
  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/discovery', discoveryRoutes);
  app.use('/register', registerRoutes, handleRegistrationBodyError);
  app.use('/login', loginRoutes, handleLoginBodyError);
  app.post('/logout', logout);
  app.get('/blocked-users', requireAuthentication, showBlockedUsers);
  app.use('/users', userSafetyRoutes, handleUserSafetyRequestError);
  app.use('/posts', postsRouter, handlePostsError);

  // Collaboration requests routes registered by Pratiksha Dadhania.
  app.use('/collaboration-requests', collaborationRequestsRouter, handleCollaborationRequestBodyError);
}
