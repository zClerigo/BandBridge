import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { engine } from 'express-handlebars';
import session from 'express-session';
import { sessionOptions } from './config/sessionSettings.js';
import configureRoutes from './routes/index.js';

const app = express();
const port = 3000;

app.engine('handlebars', engine({ defaultLayout: 'main' }));
app.set('view engine', 'handlebars');
app.set('views', join(import.meta.dirname, 'views'));

app.use('/public', express.static(join(import.meta.dirname, 'public')));
app.use('/vendor/leaflet', express.static(fileURLToPath(new URL('.', import.meta.resolve('leaflet')))));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session(sessionOptions));
app.use((req, res, next) => {
  const account = req.session?.user;
  if (typeof account?.id === 'string' && account.id &&
      typeof account.firstName === 'string' && typeof account.lastName === 'string') {
    res.locals.accountName = [account.firstName, account.lastName].filter(Boolean).join(' ') || 'Account';
    res.set('Cache-Control', 'private, no-store');
  }
  next();
});

configureRoutes(app);

app.listen(port, () => {
  console.log(`BandBridge is running at http://localhost:${port}`);
});
