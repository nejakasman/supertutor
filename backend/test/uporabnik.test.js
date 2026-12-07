const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcryptjs');

// Za teste uporabljamo ločeno začasno SQLite bazo.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'supertutor-uporabnik-test-'));
process.env.SUPERTUTOR_DB_PATH = path.join(tempDir, 'test.sqlite');

const db = require('../models/database');
require('../models/migracija');

const uporabnik = require('../models/uporabnik');
const predmet = require('../models/predmet');

function dodajPredmet(naziv) {
  return db.prepare('INSERT INTO predmet (naziv) VALUES (?)').run(naziv).lastInsertRowid;
}

function steviloUporabnikov() {
  return db.prepare('SELECT COUNT(*) AS c FROM uporabnik').get().c;
}

function steviloPovezav() {
  return db.prepare('SELECT COUNT(*) AS c FROM tutor_predmet').get().c;
}

function podatkiTutorja(dodatno = {}) {
  return {
    ime: 'Ana',
    priimek: 'Novak',
    email: 'ana@student.um.si',
    predmetIds: [],
    ...dodatno
  };
}

beforeEach(() => {
  db.prepare('DELETE FROM tutor_predmet').run();
  db.prepare('DELETE FROM predmet').run();
  db.prepare('DELETE FROM uporabnik').run();
});

after(() => {
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('uspešno ustvari tutorja in vrne začasno geslo', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId]
  }));

  assert.equal(rezultat.uspeh, true);
  assert.ok(rezultat.id);
  assert.equal(typeof rezultat.geslo, 'string');
  assert.equal(rezultat.geslo.length, 16);
  assert.match(rezultat.geslo, /^[A-Za-z0-9_-]+$/);
  assert.equal(steviloUporabnikov(), 1);
});

test('shranjena vloga je vedno tutor', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId]
  }));

  const shranjen = uporabnik.najdiPoId(rezultat.id);
  assert.equal(shranjen.vloga, 'tutor');
  assert.equal(shranjen.smer, null);
});

test('dodatna lastnost vloga se ignorira', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId],
    vloga: 'koordinator'
  }));

  assert.equal(rezultat.uspeh, true);
  assert.equal(uporabnik.najdiPoId(rezultat.id).vloga, 'tutor');
});

test('bcrypt hash se ujema z vrnjenim geslom', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId]
  }));

  const shranjen = uporabnik.najdiPoId(rezultat.id);
  assert.equal(bcrypt.compareSync(rezultat.geslo, shranjen.geslo_hash), true);
});

test('čisto geslo ni shranjeno', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId]
  }));

  const shranjen = uporabnik.najdiPoId(rezultat.id);
  assert.notEqual(shranjen.geslo_hash, rezultat.geslo);
  assert.ok(!shranjen.geslo_hash.includes(rezultat.geslo));
  assert.match(shranjen.geslo_hash, /^\$2[aby]\$/);
});

test('ustvari povezave z izbranimi predmeti', () => {
  const predmetId1 = dodajPredmet('Programiranje');
  const predmetId2 = dodajPredmet('Algoritmi');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId1, predmetId2]
  }));

  const povezave = db.prepare(
    'SELECT predmet_id FROM tutor_predmet WHERE tutor_id = ? ORDER BY predmet_id'
  ).all(rezultat.id);

  assert.deepEqual(
    povezave.map(p => p.predmet_id),
    [predmetId1, predmetId2]
  );
});

test('podvojeni ID-ji predmetov se odstranijo pred vstavljanjem', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId, predmetId, String(predmetId)]
  }));

  assert.equal(rezultat.uspeh, true);
  assert.equal(steviloPovezav(), 1);
});

test('najdiPredmetovTutorja vrne izbrane predmete', () => {
  const predmetId1 = dodajPredmet('Programiranje');
  const predmetId2 = dodajPredmet('Algoritmi');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId1, predmetId2]
  }));

  const najdeni = predmet.najdiPredmetovTutorja(rezultat.id);
  assert.deepEqual(
    najdeni.map(p => p.id).sort((a, b) => a - b),
    [predmetId1, predmetId2].sort((a, b) => a - b)
  );
});

test('e-pošta z velikimi črkami in presledki se normalizira', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    ime: '  Ana ',
    priimek: ' Novak ',
    email: '  ANA@STUDENT.UM.SI ',
    predmetIds: [predmetId]
  }));

  const shranjen = uporabnik.najdiPoId(rezultat.id);
  assert.equal(shranjen.ime, 'Ana');
  assert.equal(shranjen.priimek, 'Novak');
  assert.equal(shranjen.email, 'ana@student.um.si');
});

test('prazna izbira predmetov ne ustvari uporabnika', () => {
  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: []
  }));

  assert.equal(rezultat.uspeh, false);
  assert.equal(rezultat.napaka, 'Izberi vsaj en predmet.');
  assert.equal(steviloUporabnikov(), 0);
  assert.equal(steviloPovezav(), 0);
});

test('neveljavni ID-ji predmetov zavrnejo celoten zahtevek', () => {
  dodajPredmet('Programiranje');

  const neveljavneVrednosti = [
    -1, 0, 1.5, NaN, Infinity, 'abc', '', ' ', '1e3', '+1', null, undefined, true, {}
  ];

  for (const vrednost of neveljavneVrednosti) {
    const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
      predmetIds: [vrednost]
    }));

    assert.equal(rezultat.uspeh, false, `Vrednost ${String(vrednost)} bi morala biti zavrnjena.`);
    assert.equal(rezultat.napaka, 'Izbran predmet ni veljaven.');
    assert.equal(steviloUporabnikov(), 0);
    assert.equal(steviloPovezav(), 0);
  }
});

test('neveljaven ID med veljavnimi zavrne celoten zahtevek brez tihega filtriranja', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId, 'abc']
  }));

  assert.equal(rezultat.uspeh, false);
  assert.equal(rezultat.napaka, 'Izbran predmet ni veljaven.');
  assert.equal(steviloUporabnikov(), 0);
  assert.equal(steviloPovezav(), 0);
});

test('neobstoječ predmet ne ustvari uporabnika', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId, 999999]
  }));

  assert.equal(rezultat.uspeh, false);
  assert.equal(rezultat.napaka, 'Izbran predmet ne obstaja.');
  assert.equal(steviloUporabnikov(), 0);
  assert.equal(steviloPovezav(), 0);
});

test('neobstoječ predmet sproži rollback in ne pusti delnih zapisov', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId, 999999]
  }));

  assert.equal(rezultat.uspeh, false);
  assert.equal(uporabnik.najdiPoEmailu('ana@student.um.si'), undefined);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM predmet').get().c, 1);
  assert.equal(steviloPovezav(), 0);
});

test('podvojena e-pošta ne ustvari drugega uporabnika', () => {
  const predmetId = dodajPredmet('Programiranje');

  const prvi = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId]
  }));
  assert.equal(prvi.uspeh, true);

  const drugi = uporabnik.ustvariTutorja(podatkiTutorja({
    ime: 'Druga',
    priimek: 'Oseba',
    email: ' ANA@STUDENT.UM.SI ',
    predmetIds: [predmetId]
  }));

  assert.equal(drugi.uspeh, false);
  assert.equal(drugi.napaka, 'Uporabnik s to e-pošto že obstaja.');
  assert.equal(steviloUporabnikov(), 1);
  assert.equal(steviloPovezav(), 1);
});

test('napačna domena e-pošte ne ustvari uporabnika', () => {
  const predmetId = dodajPredmet('Programiranje');

  for (const email of ['ana@um.si', 'ana@student.um.si.si', 'ana@example.com', 'ana']) {
    const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
      email,
      predmetIds: [predmetId]
    }));

    assert.equal(rezultat.uspeh, false);
    assert.equal(rezultat.napaka, 'E-pošta mora biti @student.um.si naslov.');
    assert.equal(steviloUporabnikov(), 0);
  }
});

test('prazno ime ali priimek ne ustvari uporabnika', () => {
  const predmetId = dodajPredmet('Programiranje');

  const brezImena = uporabnik.ustvariTutorja(podatkiTutorja({
    ime: '   ',
    predmetIds: [predmetId]
  }));
  assert.equal(brezImena.uspeh, false);
  assert.equal(brezImena.napaka, 'Ime je obvezno.');

  const brezPriimka = uporabnik.ustvariTutorja(podatkiTutorja({
    priimek: '',
    predmetIds: [predmetId]
  }));
  assert.equal(brezPriimka.uspeh, false);
  assert.equal(brezPriimka.napaka, 'Priimek je obvezen.');

  assert.equal(steviloUporabnikov(), 0);
});

test('najdiTutorje vrne novega tutorja brez geslo_hash', () => {
  const predmetId = dodajPredmet('Programiranje');

  const rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
    predmetIds: [predmetId]
  }));

  const tutorji = uporabnik.najdiTutorje();
  assert.equal(tutorji.length, 1);
  assert.equal(tutorji[0].id, rezultat.id);
  assert.equal(tutorji[0].ime, 'Ana');
  assert.equal(tutorji[0].priimek, 'Novak');
  assert.deepEqual(Object.keys(tutorji[0]).sort(), ['id', 'ime', 'priimek']);
  assert.equal(tutorji[0].geslo_hash, undefined);
});

test('ob napaki pri vstavljanju povezav se uporabnik rollbacka', () => {
  const predmetId = dodajPredmet('Programiranje');
  const original = predmet.nastaviPredmeteTutorja;

  predmet.nastaviPredmeteTutorja = () => {
    throw new Error('simulirana napaka pri povezavah');
  };

  let rezultat;
  try {
    rezultat = uporabnik.ustvariTutorja(podatkiTutorja({
      predmetIds: [predmetId]
    }));
  } finally {
    predmet.nastaviPredmeteTutorja = original;
  }

  assert.equal(rezultat.uspeh, false);
  assert.equal(rezultat.napaka, 'Tutorja ni bilo mogoče dodati.');
  assert.equal(steviloUporabnikov(), 0);
  assert.equal(steviloPovezav(), 0);
  assert.equal(uporabnik.najdiPoEmailu('ana@student.um.si'), undefined);
});
