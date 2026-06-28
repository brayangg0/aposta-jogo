const { fetchFootballGames } = require('./football');
const { fetchBasketballGames } = require('./basketball');

let cachedGames = [];
let lastUpdate = null;

async function fetchAndCacheGames() {
  const [football, basketball] = await Promise.all([
    fetchFootballGames(),
    fetchBasketballGames()
  ]);

  const unique = [...football, ...basketball].filter((game, index, list) => (
    index === list.findIndex(item => item.externalId === game.externalId)
  ));

  cachedGames = unique.sort((a, b) => new Date(a.datetime) - new Date(b.datetime));
  lastUpdate = new Date().toISOString();
  console.log(`Cache esportivo atualizado com ${cachedGames.length} jogos.`);
}

function getCachedGames() {
  return cachedGames;
}

function getLastUpdate() {
  return lastUpdate;
}

module.exports = { fetchAndCacheGames, getCachedGames, getLastUpdate };
