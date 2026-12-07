import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { engine } from 'express-handlebars';
import session from 'express-session';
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
app.use(session({
  name: 'bandbridge.sid',
  secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false
}));

configureRoutes(app);

app.listen(port, () => {
  console.log(`BandBridge is running at http://localhost:${port}`);
});
