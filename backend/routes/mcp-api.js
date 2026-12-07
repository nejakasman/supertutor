
const express = require('express');
const crypto = require('crypto');

const uporabnik = require('../models/uporabnik');
const predmet = require('../models/predmet');

const router = express.Router();

/**
 * Preveri API ključ, ki ga uporablja MCP strežnik.
 */
function preveriApiKljuc(req, res, next) {
  const pricakovaniKljuc = process.env.SUPERTUTOR_MCP_API_KEY;

  if (!pricakovaniKljuc) {
    return res.status(503).json({
      napaka: 'MCP API ključ ni konfiguriran.'
    });
  }

  const avtorizacija = req.headers.authorization || '';
  const bearerKljuc = avtorizacija.startsWith('Bearer ')
    ? avtorizacija.slice(7)
    : '';

  const prejetiKljuc = bearerKljuc || req.headers['x-api-key'] || '';

  const pricakovaniBuffer = Buffer.from(pricakovaniKljuc);
  const prejetiBuffer = Buffer.from(prejetiKljuc);

  if (
    pricakovaniBuffer.length !== prejetiBuffer.length ||
    !crypto.timingSafeEqual(pricakovaniBuffer, prejetiBuffer)
  ) {
    return res.status(401).json({
      napaka: 'Neveljaven API ključ.'
    });
  }

  next();
}

router.use(preveriApiKljuc);

/**
 * GET /api/mcp/tutors
 * Vrne seznam tutorjev.
 */
router.get('/tutors', (req, res) => {
  try {
    const tutorji = uporabnik.najdiTutorje();
    res.json({ tutorji });
  } catch (napaka) {
    res.status(500).json({
      napaka: 'Napaka pri pridobivanju tutorjev.'
    });
  }
});

/**
 * GET /api/mcp/subjects
 * Vrne seznam predmetov.
 */
router.get('/subjects', (req, res) => {
  try {
    const predmeti = predmet.najdiVse();
    res.json({ predmeti });
  } catch (napaka) {
    res.status(500).json({
      napaka: 'Napaka pri pridobivanju predmetov.'
    });
  }
});

/**
 * POST /api/mcp/tutors
 * Ustvari novega tutorja.
 */
router.post('/tutors', (req, res) => {
  const { ime, priimek, email, predmetIds } = req.body || {};

  if (
    typeof ime !== 'string' ||
    typeof priimek !== 'string' ||
    typeof email !== 'string' ||
    !Array.isArray(predmetIds)
  ) {
    return res.status(400).json({
      napaka: 'Manjkajo ali so neveljavni obvezni podatki.'
    });
  }

  try {
    const rezultat = uporabnik.ustvariTutorja({
      ime,
      priimek,
      email,
      predmetIds
    });

    if (!rezultat.uspeh) {
      return res.status(400).json({
        napaka: rezultat.napaka
      });
    }

    return res.status(201).json({
      sporocilo: 'Tutor je bil uspešno ustvarjen.',
      id: rezultat.id,
      temporaryPassword: rezultat.geslo
    });
  } catch (napaka) {
    return res.status(500).json({
      napaka: 'Napaka pri ustvarjanju tutorja.'
    });
  }
});

module.exports = router;
