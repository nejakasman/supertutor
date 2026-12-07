const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('./database');
const predmet = require('./predmet');

function najdiPoEmailu(email) {
  return db.prepare('SELECT * FROM uporabnik WHERE email = ?').get(email);
}

function najdiTutorje() {
  return db.prepare(`
    SELECT id, ime, priimek
    FROM uporabnik
    WHERE vloga = 'tutor'
    ORDER BY priimek, ime
  `).all();
}

function ustvari({ ime, priimek, email, gesloHash, vloga, smer }) {
  const stmt = db.prepare(`
    INSERT INTO uporabnik (ime, priimek, email, geslo_hash, vloga, smer)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  return stmt.run(ime, priimek, email, gesloHash, vloga, smer);
}

function najdiPoId(id) {
  return db.prepare('SELECT * FROM uporabnik WHERE id = ?').get(id);
}

function normalizirajEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function generirajZacasnoGeslo() {
  return crypto.randomBytes(12).toString('base64url');
}

class NapakaPredmeta extends Error {}

const transakcija = db.transaction((podatki) => {
  const najdeniPredmeti = predmet.najdiPoIdji(podatki.predmetIds);

  if (najdeniPredmeti.length !== podatki.predmetIds.length) {
    throw new NapakaPredmeta('Izbran predmet ne obstaja.');
  }

  const rezultat = db.prepare(`
    INSERT INTO uporabnik (ime, priimek, email, geslo_hash, vloga, smer)
    VALUES (?, ?, ?, ?, 'tutor', NULL)
  `).run(podatki.ime, podatki.priimek, podatki.email, podatki.gesloHash);

  const tutorId = rezultat.lastInsertRowid;
  predmet.nastaviPredmeteTutorja(tutorId, podatki.predmetIds);

  return { id: tutorId };
});

function ustvariTutorja({ ime, priimek, email, predmetIds } = {}) {
  ime = String(ime || '').trim();
  if (!ime) {
    return { uspeh: false, napaka: 'Ime je obvezno.' };
  }
  if (ime.length > 100) {
    return { uspeh: false, napaka: 'Ime je predolgo.' };
  }

  priimek = String(priimek || '').trim();
  if (!priimek) {
    return { uspeh: false, napaka: 'Priimek je obvezen.' };
  }
  if (priimek.length > 100) {
    return { uspeh: false, napaka: 'Priimek je predolg.' };
  }

  email = normalizirajEmail(email);
  if (!email || email.length > 254 || !/^[^\s@]+@student\.um\.si$/.test(email)) {
    return { uspeh: false, napaka: 'E-pošta mora biti @student.um.si naslov.' };
  }

  const vhodniPredmeti = Array.isArray(predmetIds) ? predmetIds : [predmetIds];
  const validiraniPredmeti = [];

  for (const vrednost of vhodniPredmeti) {
    let predmetId;

    if (typeof vrednost === 'number') {
      predmetId = vrednost;
    } else if (typeof vrednost === 'string') {
      const obrezanaVrednost = vrednost.trim();
      if (!/^\d+$/.test(obrezanaVrednost)) {
        return { uspeh: false, napaka: 'Izbran predmet ni veljaven.' };
      }
      predmetId = Number(obrezanaVrednost);
    } else {
      return { uspeh: false, napaka: 'Izbran predmet ni veljaven.' };
    }

    if (!Number.isSafeInteger(predmetId) || predmetId <= 0) {
      return { uspeh: false, napaka: 'Izbran predmet ni veljaven.' };
    }

    validiraniPredmeti.push(predmetId);
  }

  const unikatniPredmeti = [...new Set(validiraniPredmeti)];

  if (unikatniPredmeti.length === 0) {
    return { uspeh: false, napaka: 'Izberi vsaj en predmet.' };
  }

  if (najdiPoEmailu(email)) {
    return { uspeh: false, napaka: 'Uporabnik s to e-pošto že obstaja.' };
  }

  const geslo = generirajZacasnoGeslo();
  const gesloHash = bcrypt.hashSync(geslo, 10);

  try {
    const rezultat = transakcija({
      ime,
      priimek,
      email,
      gesloHash,
      predmetIds: unikatniPredmeti
    });

    return { uspeh: true, id: rezultat.id, geslo };
  } catch (napaka) {
    if (napaka instanceof NapakaPredmeta) {
      return { uspeh: false, napaka: napaka.message };
    }

    if (napaka && napaka.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return { uspeh: false, napaka: 'Uporabnik s to e-pošto že obstaja.' };
    }

    return { uspeh: false, napaka: 'Tutorja ni bilo mogoče dodati.' };
  }
}

module.exports = {
  najdiPoEmailu,
  ustvari,
  najdiTutorje,
  najdiPoId,
  ustvariTutorja
};
