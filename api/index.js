const { app } = require('../server');
const db = require('../src/db/database');

let seedPromise = null;

module.exports = async (req, res) => {
  if (!seedPromise) {
    seedPromise = db.seedDefaults().catch((err) => {
      console.warn('[Vercel seed warning]:', err.message);
    });
  }
  await seedPromise;
  return app(req, res);
};
