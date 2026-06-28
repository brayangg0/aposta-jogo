const axios = require('axios');

const API_URL = process.env.SPORTS_API_URL || 'http://localhost:3001/api';

async function fetchGamesFromAPI() {
  try {
    const response = await axios.get(`${API_URL}/games`, { timeout: 5000 });
    return response.data.games || [];
  } catch (error) {
    console.error('Erro ao buscar jogos da API esportiva:', error.message);
    return [];
  }
}

module.exports = { fetchGamesFromAPI };
