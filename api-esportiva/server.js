require('dotenv').config();

const express = require('express');
const cron = require('node-cron');
const gamesRoutes = require('./routes/games');
const { fetchAndCacheGames } = require('./services/cache');

const app = express();
const PORT = process.env.API_PORT || 3001;

app.use(express.json());
app.use('/api', gamesRoutes);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

fetchAndCacheGames();

cron.schedule('0 */6 * * *', () => {
  fetchAndCacheGames();
});

app.listen(PORT, () => {
  console.log(`API esportiva em http://localhost:${PORT}`);
});
