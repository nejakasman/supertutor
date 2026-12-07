const express = require('express');
const router = express.Router();
const uporabnik = require('../models/uporabnik');
const predmet = require('../models/predmet');

function zahtevajKoordinatorja(req, res, next) {
  if (!req.session || !req.session.uporabnik || req.session.uporabnik.vloga !== 'koordinator') {
    return res.redirect('/prijava');
  }
  next();
}

router.use(zahtevajKoordinatorja);

router.get('/koordinator/pregled', (req, res) => {
  res.send(`
    Dobrodošel, koordinator!<br>
    <a href="/koordinator/tutorji/nov">Dodaj tutorja</a> |
    <a href="/odjava">Odjava</a>
  `);
});

router.get('/koordinator/tutorji/nov', (req, res) => {
  const predmeti = predmet.najdiVse();
  res.render('dodaj-tutorja', { napaka: null, podatki: {}, predmeti });
});

router.post('/koordinator/tutorji', (req, res) => {
  const telo = req.body || {};
  const { ime, priimek, email } = telo;
  const predmetIds = [].concat(telo.predmeti || []);
  const podatki = { ime, priimek, email, predmeti: predmetIds };

  const rezultat = uporabnik.ustvariTutorja({ ime, priimek, email, predmetIds });

  if (!rezultat.uspeh) {
    return res.render('dodaj-tutorja', {
      napaka: rezultat.napaka,
      podatki,
      predmeti: predmet.najdiVse()
    });
  }

  res.set('Cache-Control', 'no-store');
  res.render('tutor-dodan', {
    ime: String(ime || '').trim(),
    priimek: String(priimek || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    geslo: rezultat.geslo
  });
});

module.exports = router;
module.exports.zahtevajKoordinatorja = zahtevajKoordinatorja;
