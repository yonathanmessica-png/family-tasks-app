'use strict';
/* Persistance de l'état applicatif.
   - DATABASE_URL présent (Neon/Supabase Postgres gratuit) : état stocké
     dans Postgres, table clé-valeur JSONB, écritures sérialisées et
     atomiques (upsert). Survit aux redéploiements Render.
   - Absent : fichier JSON local (tests / développement), comme avant.
   Aucun repli silencieux : si DATABASE_URL est défini mais injoignable,
   le démarrage échoue bruyamment plutôt que de repartir sur un disque
   éphémère qui ferait réapparaître « Crée ton compte admin ». */
const fs = require('fs');
const path = require('path');

const STATE_ID = 'family-tasks';

function createFileStore(dataDir) {
  const file = path.join(dataDir, 'db.json');
  return {
    kind: 'file',
    persistent: false,
    async load() {
      try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
      catch (_) { return null; }
    },
    async save(state) {
      fs.mkdirSync(dataDir, { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
      fs.renameSync(tmp, file);
    },
    async close() {},
  };
}

/* pool : objet compatible pg.Pool (query/connect/end), injectable en test. */
function createPostgresStore(pool) {
  let ready = null;
  async function ensureTable() {
    if (!ready) {
      ready = pool.query(
        `CREATE TABLE IF NOT EXISTS family_tasks_state (
           id TEXT PRIMARY KEY,
           data JSONB NOT NULL,
           version BIGINT NOT NULL DEFAULT 1,
           updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
         )`
      );
    }
    return ready;
  }
  return {
    kind: 'postgres',
    persistent: true,
    async load() {
      await ensureTable();
      const res = await pool.query(
        'SELECT data FROM family_tasks_state WHERE id = $1', [STATE_ID]);
      if (!res.rows.length) return null;
      const data = res.rows[0].data;
      return typeof data === 'string' ? JSON.parse(data) : data;
    },
    async save(state) {
      await ensureTable();
      /* Upsert atomique d'une seule ligne : l'état entier, ou rien. */
      await pool.query(
        `INSERT INTO family_tasks_state (id, data) VALUES ($1, $2::jsonb)
         ON CONFLICT (id) DO UPDATE
           SET data = EXCLUDED.data,
               version = family_tasks_state.version + 1,
               updated_at = now()`,
        [STATE_ID, JSON.stringify(state)]);
    },
    async close() { if (pool.end) await pool.end(); },
  };
}

function createStore({ databaseUrl, dataDir, PoolImpl } = {}) {
  if (databaseUrl) {
    const Pool = PoolImpl || require('pg').Pool;
    const pool = new Pool({
      connectionString: databaseUrl,
      max: 2,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000,
    });
    /* Une erreur sur un client inactif ne doit pas tuer le serveur :
       la prochaine requête rouvrira une connexion (Neon se réveille). */
    if (pool.on) pool.on('error', (err) => console.error('Postgres pool error:', err.message));
    return createPostgresStore(pool);
  }
  return createFileStore(dataDir);
}

/* File d'écriture sérialisée : les sauvegardes partent dans l'ordre,
   chacune photographie l'état au moment de l'appel. */
function createSaver(store, getState) {
  let queue = Promise.resolve();
  let lastError = null;
  function save() {
    const snapshot = JSON.parse(JSON.stringify(getState()));
    queue = queue.then(() => store.save(snapshot)).catch((err) => {
      lastError = err;
      console.error('Échec de sauvegarde persistante :', err.message);
      throw err;
    });
    /* Évite un unhandledRejection si l'appelant n'attend pas. */
    queue.catch(() => {});
    return queue;
  }
  async function flush() { await queue; if (lastError) { const e = lastError; lastError = null; throw e; } }
  return { save, flush };
}

module.exports = { createStore, createFileStore, createPostgresStore, createSaver, STATE_ID };
