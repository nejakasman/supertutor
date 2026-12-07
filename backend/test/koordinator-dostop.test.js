const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');

// Za teste uporabljamo ločeno začasno SQLite bazo.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'supertutor-koordinator-dostop-'));
process.env.SUPERTUTOR_DB_PATH = path.join(tempDir, 'test.sqlite');

const db = require('../models/database');
require('../models/migracija');

// Naložimo dejansko aplikacijo, da preverimo tudi vrstni red usmerjanja.
const app = require('../app');

const testnoGeslo = 'TestnoGeslo123!';
let streznik;
let osnovni;

function noviJar() {
  let cookie = '';

  return {
    shrani(odgovor) {
      for (const vrednost of odgovor.headers.getSetCookie()) {
        cookie = vrednost.split(';')[0];
      }
    },
    glava() {
      return cookie;
    }
  };
}

async function zahtevaj(jar, pot, moznosti = {}) {
  const glave = { ...(moznosti.headers || {}) };

  if (jar && jar.glava()) {
    glave.cookie = jar.glava();
  }

  const odgovor = await fetch(osnovni + pot, {
    redirect: 'manual',
    ...moznosti,
    headers: glave
  });

  if (jar) {
    jar.shrani(odgovor);
  }

  return {
    status: odgovor.status,
    location: odgovor.headers.get('location'),
    body: await odgovor.text()
  };
}

function obrazec(polja) {
  return {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(polja).toString()
  };
}

function prijava(jar, email) {
  return zahtevaj(jar, '/prijava', obrazec({ email, geslo: testnoGeslo }));
}

before(async () => {
  const gesloHash = bcrypt.hashSync(testnoGeslo, 10);
  const vstavi = db.prepare(`
    INSERT INTO uporabnik (ime, priimek, email, geslo_hash, vloga, smer)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  vstavi.run('Kaja', 'Koordinator', 'koordinator@student.um.si', gesloHash, 'koordinator', null);
  vstavi.run('Miha', 'Student', 'student@student.um.si', gesloHash, 'student', 'FRI');
  vstavi.run('Stari', 'Tutor', 'tutor@student.um.si', gesloHash, 'tutor', null);

  db.prepare('INSERT INTO predmet (naziv) VALUES (?)').run('Programiranje');

  streznik = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  osnovni = `http://127.0.0.1:${streznik.address().port}`;
});

after(async () => {
  if (streznik) {
    await new Promise((resolve) => streznik.close(resolve));
  }
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('neprijavljen uporabnik nima dostopa do preglednih strani', async () => {
  for (const pot of ['/student/pregled', '/tutor/pregled']) {
    const odgovor = await zahtevaj(null, pot);

    assert.equal(odgovor.status, 302, `Neprijavljen uporabnik ne sme dostopati do ${pot}.`);
    assert.equal(odgovor.location, '/prijava');
  }
});

test('prijavljen študent lahko odpre /student/pregled', async () => {
  const jar = noviJar();

  const prijavaOdgovor = await prijava(jar, 'student@student.um.si');
  assert.equal(prijavaOdgovor.status, 302);
  assert.equal(prijavaOdgovor.location, '/student/pregled');

  const odgovor = await zahtevaj(jar, '/student/pregled');
  assert.equal(odgovor.status, 200);
  assert.match(odgovor.body, /Dobrodošel, Miha!/);
});

test('prijavljen tutor lahko odpre /tutor/pregled', async () => {
  const jar = noviJar();

  const prijavaOdgovor = await prijava(jar, 'tutor@student.um.si');
  assert.equal(prijavaOdgovor.status, 302);
  assert.equal(prijavaOdgovor.location, '/tutor/pregled');

  const odgovor = await zahtevaj(jar, '/tutor/pregled');
  assert.equal(odgovor.status, 200);
  assert.match(odgovor.body, /Dobrodošel, Stari!/);
});

test('študent in tutor še vedno nimata dostopa do koordinatorjevih poti', async () => {
  for (const email of ['student@student.um.si', 'tutor@student.um.si']) {
    const jar = noviJar();
    await prijava(jar, email);

    for (const pot of ['/koordinator/pregled', '/koordinator/tutorji/nov']) {
      const odgovor = await zahtevaj(jar, pot);

      assert.equal(odgovor.status, 302, `${email} ne sme dostopati do ${pot}.`);
      assert.equal(odgovor.location, '/prijava');
    }

    const postOdgovor = await zahtevaj(jar, '/koordinator/tutorji', obrazec({}));
    assert.equal(postOdgovor.status, 302);
    assert.equal(postOdgovor.location, '/prijava');
  }
});

test('koordinator lahko dostopa do svojih poti', async () => {
  const jar = noviJar();

  const prijavaOdgovor = await prijava(jar, 'koordinator@student.um.si');
  assert.equal(prijavaOdgovor.status, 302);
  assert.equal(prijavaOdgovor.location, '/koordinator/pregled');

  const pregled = await zahtevaj(jar, '/koordinator/pregled');
  assert.equal(pregled.status, 200);
  assert.match(pregled.body, /Dodaj tutorja/);

  const obrazecStran = await zahtevaj(jar, '/koordinator/tutorji/nov');
  assert.equal(obrazecStran.status, 200);
  assert.match(obrazecStran.body, /<h1>Dodaj tutorja<\/h1>/);
});
