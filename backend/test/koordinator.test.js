const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Za teste uporabljamo ločeno začasno SQLite bazo.
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'supertutor-koordinator-test-'));
process.env.SUPERTUTOR_DB_PATH = path.join(tempDir, 'test.sqlite');

const db = require('../models/database');
const { zahtevajKoordinatorja } = require('../routes/koordinator');

after(() => {
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function pripraviMock(session) {
  const rezultat = { preusmeritev: null };
  const req = { session };
  const res = {
    redirect(cilj) {
      rezultat.preusmeritev = cilj;
    }
  };
  let nextKlican = false;
  const next = () => {
    nextKlican = true;
  };

  return {
    req,
    res,
    next,
    rezultat,
    jeNextKlican: () => nextKlican
  };
}

test('neprijavljenega uporabnika preusmeri na prijavo', () => {
  const { req, res, next, rezultat, jeNextKlican } = pripraviMock({});

  zahtevajKoordinatorja(req, res, next);

  assert.equal(rezultat.preusmeritev, '/prijava');
  assert.equal(jeNextKlican(), false);
});

test('prijavljenega študenta preusmeri na prijavo', () => {
  const { req, res, next, rezultat, jeNextKlican } = pripraviMock({
    uporabnik: { vloga: 'student' }
  });

  zahtevajKoordinatorja(req, res, next);

  assert.equal(rezultat.preusmeritev, '/prijava');
  assert.equal(jeNextKlican(), false);
});

test('prijavljenega tutorja preusmeri na prijavo', () => {
  const { req, res, next, rezultat, jeNextKlican } = pripraviMock({
    uporabnik: { vloga: 'tutor' }
  });

  zahtevajKoordinatorja(req, res, next);

  assert.equal(rezultat.preusmeritev, '/prijava');
  assert.equal(jeNextKlican(), false);
});

test('prijavljenega koordinatorja spusti naprej', () => {
  const { req, res, next, rezultat, jeNextKlican } = pripraviMock({
    uporabnik: { vloga: 'koordinator' }
  });

  zahtevajKoordinatorja(req, res, next);

  assert.equal(rezultat.preusmeritev, null);
  assert.equal(jeNextKlican(), true);
});

test('manjkajoča seja se obravnava kot neprijavljen uporabnik', () => {
  const { req, res, next, rezultat, jeNextKlican } = pripraviMock(undefined);
  delete req.session;

  assert.doesNotThrow(() => zahtevajKoordinatorja(req, res, next));
  assert.equal(rezultat.preusmeritev, '/prijava');
  assert.equal(jeNextKlican(), false);
});
