import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { engine } from 'express-handlebars';
import session from 'express-session';
import { sessionOptions } from './config/sessionSettings.js';
import { exposeSessionUser } from './middleware/authentication.js';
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
app.use(exposeSessionUser);

configureRoutes(app);

app.use((error, req, res, next) => {
  if (error.type !== 'entity.parse.failed' || error.status !== 400) return next(error);

  const message = 'The request could not be read. Check your input and try again.';
  const formats = req.is('application/json') ? ['json', 'html'] : ['html', 'json'];
  if (req.accepts(formats) === 'json') return res.status(400).json({ error: message });
  return res.status(400).render('error', { title: 'Invalid request', error: message });
});

app.listen(port, () => {
  console.log(`BandBridge is running at http://localhost:${port}`);
});
