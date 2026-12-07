const express = require('express');
const session = require('express-session');
const path = require('path');

require('dotenv').config({
  path: path.resolve(__dirname, '../.env')
});

require('./models/migracija'); // ustvari tabele ob zagonu, če še ne obstajajo
const mcpApiRoutes = require('./routes/mcp-api');

const authRoutes = require('./routes/auth');
const terminiRoutes = require('./routes/termini');
const studentRoutes = require('./routes/student');
const koordinatorRoutes = require('./routes/koordinator');

const app = express();
const PORT = 3000;

// EJS kot template engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware za branje podatkov iz obrazcev
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use('/api/mcp', mcpApiRoutes);

// Seje
app.use(session({
  secret: 'supertutor-skrivnost',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 60 * 60 * 1000 } 
}));

// Testna začetna stran
app.get('/', (req, res) => {
  res.send(`
    SuperTutor strežnik deluje!<br>
    <a href="/prijava">Prijava</a> | <a href="/registracija">Registracija</a>
  `);
});

app.use('/', authRoutes);
app.use('/', terminiRoutes);
app.use('/', studentRoutes);

// Middleware, ki preveri, ali je uporabnik prijavljen
function zahtevajPrijavo(req, res, next) {
  if (!req.session.uporabnik) {
    return res.redirect('/prijava');
  }
  next();
}

app.get('/student/pregled', zahtevajPrijavo, (req, res) => {
  res.send(`
    Dobrodošel, ${req.session.uporabnik.ime}!<br>
    <a href="/student/tutorji">Poišči tutorja</a> |
    <a href="/student/termini">Moji termini</a> |
    <a href="/student/zahteve">Moje zahteve</a> |
    <a href="/odjava">Odjava</a>
  `);
});

app.get('/tutor/pregled', zahtevajPrijavo, (req, res) => {
  res.send(`
    Dobrodošel, ${req.session.uporabnik.ime}!<br>
    <a href="/tutor/dostopnost">Moja dostopnost</a> |
    <a href="/tutor/zahteve">Čakajoče zahteve</a> |
    <a href="/odjava">Odjava</a>
  `);
});

// Koordinatorjev router je montiran za splošnima pregledoma študenta in tutorja,
// da njegov middleware ne prestreže teh dveh poti.
app.use('/', koordinatorRoutes);

module.exports = app;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Strežnik teče na http://localhost:${PORT}`);
  });
}