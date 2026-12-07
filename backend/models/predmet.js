const db = require('./database');

function najdiPredmetovTutorja(tutorId) {
  return db.prepare(`
    SELECT predmet.* FROM predmet
    JOIN tutor_predmet ON predmet.id = tutor_predmet.predmet_id
    WHERE tutor_predmet.tutor_id = ?
  `).all(tutorId);
}

function najdiVse() {
  return db.prepare(`
    SELECT id, naziv FROM predmet ORDER BY naziv
  `).all();
}

function najdiPoIdji(ids) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return [];
  }

  const mesta = ids.map(() => '?').join(', ');
  return db.prepare(`
    SELECT id FROM predmet WHERE id IN (${mesta})
  `).all(...ids);
}

function nastaviPredmeteTutorja(tutorId, predmetIds) {
  const stmt = db.prepare(`
    INSERT INTO tutor_predmet (tutor_id, predmet_id) VALUES (?, ?)
  `);

  for (const predmetId of predmetIds) {
    stmt.run(tutorId, predmetId);
  }
}

module.exports = {
  najdiPredmetovTutorja,
  najdiVse,
  najdiPoIdji,
  nastaviPredmeteTutorja
};