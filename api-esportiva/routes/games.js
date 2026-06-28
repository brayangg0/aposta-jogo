const express = require('express');
const { getCachedGames, getLastUpdate, fetchAndCacheGames } = require('../services/cache');

const router = express.Router();

router.get('/games', (req, res) => {
  const now = new Date().toISOString();
  const games = getCachedGames()
    .filter(game => game.datetime > now)
    .sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
  res.json({ count: games.length, lastUpdate: getLastUpdate(), games });
});

router.get('/games/sport/:sport', (req, res) => {
  const sport = req.params.sport.toLowerCase();
  const now = new Date().toISOString();
  const games = getCachedGames()
    .filter(game => game.datetime > now && game.sport.toLowerCase() === sport);
  res.json({ count: games.length, lastUpdate: getLastUpdate(), games });
});

router.post('/games/refresh', async (req, res) => {
  await fetchAndCacheGames();
  res.json({ success: true, count: getCachedGames().length, lastUpdate: getLastUpdate() });
});

router.get('/games/:externalId', (req, res) => {
  const game = getCachedGames().find(item => item.externalId === req.params.externalId);
  if (!game) return res.status(404).json({ error: 'Jogo nao encontrado' });
  return res.json(game);
});

module.exports = router;
