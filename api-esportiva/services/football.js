const axios = require('axios');

const API_KEY = process.env.FOOTBALL_API_KEY;
const BASE_URL = 'https://api.football-data.org/v4';

async function fetchFootballGames() {
  if (!API_KEY) return mockFootballGames();

  try {
    const today = new Date();
    const dateFrom = today.toISOString().slice(0, 10);
    const dateTo = new Date(today.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const response = await axios.get(`${BASE_URL}/matches`, {
      params: { dateFrom, dateTo },
      headers: { 'X-Auth-Token': API_KEY },
      timeout: 8000
    });

    return (response.data.matches || [])
      .filter(match => ['SCHEDULED', 'TIMED'].includes(match.status))
      .map(match => ({
        sport: 'Futebol',
        league: match.competition?.name || 'Liga',
        team1: match.homeTeam.name,
        team2: match.awayTeam.name,
        datetime: match.utcDate,
        odd_win1: 2.0,
        odd_draw: 3.2,
        odd_win2: 2.5,
        externalId: `football_${match.id}`
      }));
  } catch (error) {
    console.error('Falha na fonte de futebol:', error.message);
    return mockFootballGames();
  }
}

function mockFootballGames() {
  const teams = [
    ['Flamengo', 'Palmeiras'],
    ['Sao Paulo', 'Corinthians'],
    ['Gremio', 'Internacional'],
    ['Cruzeiro', 'Atletico-MG'],
    ['Bahia', 'Fortaleza']
  ];

  return teams.map((pair, index) => {
    const date = new Date(Date.now() + (index + 1) * 90 * 60 * 1000);
    return {
      sport: 'Futebol',
      league: 'Liga Teste',
      team1: pair[0],
      team2: pair[1],
      datetime: date.toISOString(),
      odd_win1: Number((1.7 + index * 0.12).toFixed(2)),
      odd_draw: Number((3.1 + index * 0.08).toFixed(2)),
      odd_win2: Number((2.35 - index * 0.07).toFixed(2)),
      externalId: `mock_football_${index}`
    };
  });
}

module.exports = { fetchFootballGames };
