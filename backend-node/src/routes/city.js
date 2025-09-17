import express from 'express';
import { query } from '../db.js';

export const cityRouter = express.Router();

// GET /public/cities
cityRouter.get('/public/cities', async (req, res) => {
  try {
    const search = (req.query.search || '').toString().trim();
    let r;
    if (search) {
      r = await query('SELECT id, name FROM "City" WHERE LOWER(name) LIKE LOWER($1) ORDER BY name', ['%' + search + '%']);
    } else {
      r = await query('SELECT id, name FROM "City" ORDER BY name');
    }
    const results = [];
    for (const c of r.rows) {
      const ap = await query('SELECT name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [c.id]);
      results.push({ id: c.id, name: c.name, airportName: ap.rowCount ? ap.rows[0].name : null });
    }
    return res.json(results);
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero delle città: ' + e.message });
  }
});

// GET /cities
cityRouter.get('/cities', async (req, res) => {
  try {
    const search = (req.query.search || '').toString().trim();
    const where = search ? 'WHERE LOWER(name) LIKE LOWER($1)' : '';
    const params = search ? ['%' + search + '%'] : [];
    const r = await query(`SELECT id, name FROM "City" ${where}`, params);
    const results = [];
    for (const c of r.rows) {
      const ap = await query('SELECT name FROM "Airport" WHERE "idCity"=$1 ORDER BY id ASC LIMIT 1', [c.id]);
      results.push({ id: c.id, name: c.name, code: '', airportName: ap.rowCount ? ap.rows[0].name : null });
    }
    return res.json(results);
  } catch (e) {
    return res.status(500).json({ error: 'Errore nel recupero delle città: ' + e.message });
  }
});

// POST /cities
cityRouter.post('/cities', async (req, res) => {
  try {
    const { name } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Il campo name è obbligatorio' });
    const exists = await query('SELECT 1 FROM "City" WHERE name=$1', [name]);
    if (exists.rowCount) return res.status(400).json({ error: 'Una città con questo nome esiste già' });
    const ins = await query('INSERT INTO "City" (name) VALUES ($1) RETURNING id, name', [name]);
    return res.status(201).json(ins.rows[0]);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
});

