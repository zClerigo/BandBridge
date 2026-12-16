import discoveryRoutes from './discovery.js';
import loginRoutes, { handleLoginBodyError, logout } from './login.js';
import messageRoutes, { handleMessagingRequestError } from './messages.js';
import registerRoutes, { handleRegistrationBodyError } from './register.js';
import postsRouter, { handlePostsError } from './posts.js';
import userSafetyRoutes, { handleUserSafetyRequestError, showBlockedUsers } from './userSafety.js';
import profileRoutes from './profile.js';
import { requireAuthentication } from '../middleware/authentication.js';

// Bands router imported by Pratiksha Dadhania.
import bandsRouter from './bands.js';
import jamSessionRoutes from './jamSessions.js';
import jamCalendarRoutes from './jamCalendar.js';
import teacherRoutes from './teachers.js';
import notificationRoutes, { exposeUnreadCount } from './notifications.js';

// Collaboration requests router imported by Pratiksha Dadhania.
import collaborationRequestsRouter, {
  handleCollaborationRequestBodyError
} from './collaborationRequests.js';

export default function configureRoutes(app) {
  app.use(exposeUnreadCount);

  app.get('/', (_req, res) => {
    res.render('home', { title: 'BandBridge' });
  });

  app.use('/profile', profileRoutes);
  app.use('/discovery', discoveryRoutes);
  app.use('/register', registerRoutes, handleRegistrationBodyError);
  app.use('/login', loginRoutes, handleLoginBodyError);
  app.post('/logout', logout);
  app.use('/messages', messageRoutes, handleMessagingRequestError);
  app.get('/blocked-users', requireAuthentication, showBlockedUsers);
  app.use('/users', userSafetyRoutes, handleUserSafetyRequestError);
  app.use('/posts', postsRouter, handlePostsError);

  // Bands routes registered by Pratiksha Dadhania.
  app.use('/bands', requireAuthentication, bandsRouter);
  app.use('/jam-sessions/calendar', jamCalendarRoutes);
  app.use('/jam-sessions', jamSessionRoutes);
  app.use('/teachers', teacherRoutes);

  // Collaboration requests routes registered by Pratiksha Dadhania.
  app.use('/collaboration-requests', collaborationRequestsRouter, handleCollaborationRequestBodyError);
  app.use('/notifications', notificationRoutes);
}