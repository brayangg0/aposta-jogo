const axios = require('axios');

const API_KEY = process.env.SPORTSDB_API_KEY || '3';
const BASE_URL = 'https://www.thesportsdb.com/api/v1/json';

async function fetchBasketballGames() {
  if (process.env.DISABLE_EXTERNAL_SPORTS === '1') return mockBasketballGames();

  try {
    const response = await axios.get(`${BASE_URL}/${API_KEY}/eventsnextleague.php`, {
      params: { id: 4387 },
      timeout: 8000
    });

    const events = response.data.events || [];
    if (!events.length) return mockBasketballGames();

    return events.map(event => ({
      sport: 'Basquete',
      league: event.strLeague || 'NBA',
      team1: event.strHomeTeam,
      team2: event.strAwayTeam,
      datetime: `${event.dateEvent}T${event.strTime || '00:00:00'}Z`,
      odd_win1: 1.9,
      odd_draw: null,
      odd_win2: 1.9,
      externalId: `basketball_${event.idEvent}`
    }));
  } catch (error) {
    console.error('Falha na fonte de basquete:', error.message);
    return mockBasketballGames();
  }
}

function mockBasketballGames() {
  const teams = [
    ['Lakers', 'Celtics'],
    ['Warriors', 'Bulls'],
    ['Heat', 'Nets']
  ];

  return teams.map((pair, index) => {
    const date = new Date(Date.now() + (index + 2) * 75 * 60 * 1000);
    return {
      sport: 'Basquete',
      league: 'NBA Teste',
      team1: pair[0],
      team2: pair[1],
      datetime: date.toISOString(),
      odd_win1: Number((1.82 + index * 0.05).toFixed(2)),
      odd_draw: null,
      odd_win2: Number((1.95 - index * 0.04).toFixed(2)),
      externalId: `mock_basketball_${index}`
    };
  });
}

module.exports = { fetchBasketballGames };
