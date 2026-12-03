// Saves orders, accounts, codes and settings in a Postgres database (DATABASE_URL).
// On Vercel every request may run on a different server, so each request reloads the data first.
// Without DATABASE_URL (local testing only) it uses local files.
const fs = require('fs'), path = require('path');
const NAMES = ['orders', 'users', 'codes', 'settings', 'requests', 'attempts', 'resets', 'resetCodes', 'resetTries'];
const cache = {}, url = process.env.DATABASE_URL;
let pool = null, chain = Promise.resolve();

const ready = (async () => {
  if (url) {
    const {Pool} = require('pg');
    pool = new Pool({connectionString: url.split('?')[0], max: 3,
      ssl: /localhost|127\.0\.0\.1/.test(url) ? false : {rejectUnauthorized: false}});
    if (pool.on) pool.on('error', e => console.error('Database connection error:', e.message));
    await pool.query('CREATE TABLE IF NOT EXISTS kv (name TEXT PRIMARY KEY, data JSONB NOT NULL)');
  } else if (process.env.VERCEL) {
    throw new Error('DATABASE_URL is not set');
  } else {
    for (const n of NAMES) {
      const f = path.join(__dirname, n + '.json');
      if (fs.existsSync(f)) cache[n] = JSON.parse(fs.readFileSync(f, 'utf8'));
    }
  }
})();
ready.catch(e => console.error('Storage failed:', e.message));

exports.refresh = async () => {                 // load the newest copy of everything
  await ready;
  if (pool) for (const r of (await pool.query('SELECT name, data FROM kv')).rows) cache[r.name] = r.data;
};
exports.get = (name, fallback) => (cache[name] === undefined ? fallback : cache[name]);
exports.set = (name, data) => {
  cache[name] = data;
  if (!pool) { fs.writeFileSync(path.join(__dirname, name + '.json'), JSON.stringify(data, null, 2)); return Promise.resolve(); }
  const json = JSON.stringify(data);            // writes run one after another so the newest always wins
  chain = chain.then(() => pool.query(
    'INSERT INTO kv (name, data) VALUES ($1, $2) ON CONFLICT (name) DO UPDATE SET data = EXCLUDED.data', [name, json]))
    .catch(e => console.error('Save failed:', e.message));
  return chain;
};
