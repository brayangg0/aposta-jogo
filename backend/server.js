const path = require('path');
const express = require('express');
const session = require('express-session');
const SQLiteStoreFactory = require('connect-sqlite3');
const bcrypt = require('bcryptjs');
const { initDb, run, get, all } = require('./database');
const { fetchGamesFromAPI } = require('./apiClient');

const app = express();
const PORT = process.env.PORT || 3000;
const SQLiteStore = SQLiteStoreFactory(session);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});
app.use(session({
  store: new SQLiteStore({ db: 'sessions.sqlite', dir: __dirname }),
  secret: process.env.SESSION_SECRET || 'troque-este-segredo-local',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 8, sameSite: 'lax' }
}));

app.get('/r/:code', async (req, res) => {
  const user = await get('SELECT id FROM users WHERE referralCode = ?', [req.params.code]);
  if (user) req.session.referralUserId = user.id;
  res.redirect(req.session.user ? '/dashboard.html' : '/');
});

app.use(express.static(path.join(__dirname, '../frontend')));

function requireAuth(req, res, next) {
  if (req.session.user) return next();
  return res.status(401).json({ error: 'Nao autenticado' });
}

function requireAdmin(req, res, next) {
  if (req.session.user && req.session.user.isAdmin) return next();
  return res.status(403).json({ error: 'Acesso negado' });
}

function publicUser(user) {
  return {
    id: user.id,
    username: user.username,
    isAdmin: Boolean(user.isAdmin),
    referralCode: user.referralCode,
    balance: Number(user.balance || 0)
  };
}

function n(value) {
  return Number(value).toFixed(2);
}

function market(key, label, odds) {
  return { key, label, odds: Number(n(odds)) };
}

function buildGameMarkets(game) {
  const home = game.team1;
  const away = game.team2;
  const favOdd = Math.min(Number(game.odd_win1), Number(game.odd_win2));
  const fav = Number(game.odd_win1) <= Number(game.odd_win2) ? home : away;
  const dog = fav === home ? away : home;

  return [
    {
      id: 'popular',
      name: 'Popular',
      groups: [
        {
          title: 'Resultado Final',
          tags: ['Pagamento antecipado', 'Acum. aumentado'],
          options: [
            market('win1', home, game.odd_win1),
            market('draw', 'Empate', game.odd_draw || 3.2),
            market('win2', away, game.odd_win2)
          ]
        },
        {
          title: 'Resultado Final - Precos Ajustados',
          tags: ['Precos ajustados'],
          options: [
            market('adj_win1', home, Number(game.odd_win1) + 0.12),
            market('adj_draw', 'Empate', Number(game.odd_draw || 3.2) + 0.18),
            market('adj_win2', away, Number(game.odd_win2) + 0.15)
          ]
        },
        {
          title: 'Para se Qualificar',
          options: [
            market('qualify_1', home, Math.max(1.22, Number(game.odd_win1) - 0.45)),
            market('qualify_2', away, Math.max(1.22, Number(game.odd_win2) - 0.45))
          ]
        },
        {
          title: 'Aposta Aumentada',
          options: [
            market('boost_fav_btts', `${fav} vence e ambas marcam`, favOdd + 2.1),
            market('boost_over_corners', 'Mais de 8.5 escanteios e mais de 1.5 gols', 3.75)
          ]
        }
      ]
    },
    {
      id: 'criar',
      name: 'Criar Aposta',
      groups: [
        {
          title: 'Combinacoes populares',
          options: [
            market('builder_fav_over15', `${fav} ou empate + mais de 1.5 gols`, 2.05),
            market('builder_btts_corners', 'Ambas marcam + mais de 7.5 escanteios', 3.4),
            market('builder_cards_goals', 'Mais de 2.5 gols + mais de 3.5 cartoes', 4.2)
          ]
        }
      ]
    },
    {
      id: 'marcadores',
      name: 'Marcadores',
      groups: [
        {
          title: 'Jogador para marcar a qualquer momento',
          options: [
            market('scorer_home_9', `${home} - Camisa 9`, 2.7),
            market('scorer_home_10', `${home} - Camisa 10`, 3.1),
            market('scorer_away_9', `${away} - Camisa 9`, 3.25),
            market('scorer_away_10', `${away} - Camisa 10`, 3.6)
          ]
        }
      ]
    },
    {
      id: 'chutes',
      name: 'Chutes',
      groups: [
        {
          title: 'Chutes no jogo',
          options: [
            market('shots_over_18', 'Mais de 18.5 chutes totais', 1.83),
            market('shots_under_18', 'Menos de 18.5 chutes totais', 1.95),
            market('sot_home_over_4', `${home} mais de 4.5 chutes no alvo`, 2.15),
            market('sot_away_over_3', `${away} mais de 3.5 chutes no alvo`, 2.25)
          ]
        }
      ]
    },
    {
      id: 'cartoes',
      name: 'Cartoes/Faltas',
      groups: [
        {
          title: 'Cartoes',
          options: [
            market('cards_over_3', 'Mais de 3.5 cartoes', 1.72),
            market('cards_under_3', 'Menos de 3.5 cartoes', 2.05),
            market('home_card_first', `${home} recebe o primeiro cartao`, 1.95),
            market('away_card_first', `${away} recebe o primeiro cartao`, 2.05)
          ]
        },
        {
          title: 'Faltas',
          options: [
            market('fouls_over_24', 'Mais de 24.5 faltas', 1.9),
            market('fouls_under_24', 'Menos de 24.5 faltas', 1.86)
          ]
        }
      ]
    },
    {
      id: 'jogador',
      name: 'Estatisticas do Jogador',
      groups: [
        {
          title: 'Desempenho do jogador',
          options: [
            market('player_passes_40', `${home} - meia 40+ passes`, 1.75),
            market('player_tackles_2', `${away} - volante 2+ desarmes`, 2.05),
            market('player_fouls_2', `${dog} - atacante 2+ faltas sofridas`, 1.9)
          ]
        }
      ]
    },
    {
      id: 'resultado',
      name: 'Resultado',
      groups: [
        {
          title: 'Placar correto',
          options: [
            market('score_1_0', `${home} 1 x 0`, 7.5),
            market('score_1_1', '1 x 1', 6.8),
            market('score_2_1', `${home} 2 x 1`, 8.2),
            market('score_0_1', `${away} 1 x 0`, 8.5)
          ]
        },
        {
          title: 'Dupla chance',
          options: [
            market('dc_1x', `${home} ou empate`, 1.35),
            market('dc_12', `${home} ou ${away}`, 1.28),
            market('dc_x2', `Empate ou ${away}`, 1.55)
          ]
        }
      ]
    },
    {
      id: 'escanteios',
      name: 'Escanteios',
      groups: [
        {
          title: 'Total de escanteios',
          options: [
            market('corners_over_8', 'Mais de 8.5 escanteios', 1.85),
            market('corners_under_8', 'Menos de 8.5 escanteios', 1.9),
            market('home_corners_over_4', `${home} mais de 4.5 escanteios`, 2.05),
            market('away_corners_over_3', `${away} mais de 3.5 escanteios`, 2.15)
          ]
        }
      ]
    },
    {
      id: 'gols',
      name: 'Gols',
      groups: [
        {
          title: 'Total de gols',
          options: [
            market('goals_over_15', 'Mais de 1.5 gols', 1.36),
            market('goals_over_25', 'Mais de 2.5 gols', 1.95),
            market('goals_under_25', 'Menos de 2.5 gols', 1.82),
            market('btts_yes', 'Ambas marcam - Sim', 1.9),
            market('btts_no', 'Ambas marcam - Nao', 1.85)
          ]
        }
      ]
    },
    {
      id: 'tempo',
      name: '1 Tempo/2 Tempo',
      groups: [
        {
          title: 'Intervalo e segundo tempo',
          options: [
            market('ht_draw', 'Empate no intervalo', 2.05),
            market('ht_home', `${home} vence o 1 tempo`, 2.75),
            market('second_half_more_goals', '2 tempo com mais gols', 2.0),
            market('ht_ft_home_home', `${home}/${home}`, 3.4)
          ]
        }
      ]
    },
    {
      id: 'outro',
      name: 'Outro',
      groups: [
        {
          title: 'Mercados especiais',
          options: [
            market('penalty_yes', 'Penalti no jogo - Sim', 3.0),
            market('red_card_yes', 'Cartao vermelho - Sim', 4.2),
            market('var_goal', 'Gol confirmado por VAR', 5.0)
          ]
        }
      ]
    }
  ];
}

function countMarketOptions(game) {
  return buildGameMarkets(game).reduce((total, category) => {
    const categoryTotal = category.groups.reduce((sum, group) => sum + group.options.length, 0);
    return total + categoryTotal;
  }, 0);
}

function countExtraMarketOptions(game) {
  return Math.max(0, countMarketOptions(game) - 3);
}

function findMarketOption(game, key) {
  for (const category of buildGameMarkets(game)) {
    for (const group of category.groups) {
      const option = group.options.find(item => item.key === key);
      if (option) return option;
    }
  }
  return null;
}

function resolveBuilderMarket(game, keys) {
  if (!Array.isArray(keys)) return null;
  const uniqueKeys = [...new Set(keys.map(String))];
  if (uniqueKeys.length < 2 || uniqueKeys.length > 8) return null;

  const options = uniqueKeys.map(key => findMarketOption(game, key));
  if (options.some(option => !option)) return null;

  const odds = Math.min(99, options.reduce((total, option) => total * Number(option.odds), 1));
  return {
    betType: `builder:${uniqueKeys.join('+')}`,
    odds: Number(n(odds)),
    options
  };
}

async function syncGamesFromAPI() {
  const games = await fetchGamesFromAPI();
  for (const game of games) {
    await run(
      `INSERT INTO games (externalId, sport, league, team1, team2, datetime, odd_win1, odd_draw, odd_win2, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')
       ON CONFLICT(externalId) DO UPDATE SET
        sport=excluded.sport,
        league=excluded.league,
        team1=excluded.team1,
        team2=excluded.team2,
        datetime=excluded.datetime,
        odd_win1=excluded.odd_win1,
        odd_draw=excluded.odd_draw,
        odd_win2=excluded.odd_win2,
        status='scheduled'`,
      [
        game.externalId,
        game.sport,
        game.league || null,
        game.team1,
        game.team2,
        game.datetime,
        Number(game.odd_win1),
        game.odd_draw == null ? null : Number(game.odd_draw),
        Number(game.odd_win2)
      ]
    );
  }
  return games.length;
}

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await get('SELECT * FROM users WHERE username = ?', [username]);
  if (!user || !await bcrypt.compare(password || '', user.password)) {
    return res.status(401).json({ error: 'Credenciais invalidas' });
  }
  req.session.user = publicUser(user);
  return res.json({ success: true, user: req.session.user });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy(() => res.json({ success: true }));
});

app.get('/api/me', requireAuth, async (req, res) => {
  const user = await get('SELECT id, username, isAdmin, referralCode, balance FROM users WHERE id = ?', [req.session.user.id]);
  req.session.user = publicUser(user);
  res.json({ user: { ...req.session.user, hasReferralOrigin: Boolean(req.session.referralUserId) } });
});

app.get('/api/users', requireAdmin, async (req, res) => {
  const users = await all('SELECT id, username, isAdmin, referralCode, balance, createdAt FROM users ORDER BY username');
  res.json(users.map(user => ({ ...user, isAdmin: Boolean(user.isAdmin) })));
});

app.post('/api/users', requireAdmin, async (req, res) => {
  const { username, password, isAdmin, balance } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Informe usuario e senha' });
  const hash = await bcrypt.hash(password, 10);
  try {
    const result = await run(
      'INSERT INTO users (username, password, isAdmin, referralCode, balance) VALUES (?, ?, ?, ?, ?)',
      [username.trim(), hash, isAdmin ? 1 : 0, `u${Date.now().toString(36)}-${username.trim().replace(/[^a-z0-9]/gi, '').toLowerCase() || 'user'}`, Number(balance || 0)]
    );
    res.status(201).json({ id: result.lastID });
  } catch (error) {
    res.status(400).json({ error: 'Usuario ja existe ou dados invalidos' });
  }
});

app.put('/api/users/:id', requireAdmin, async (req, res) => {
  const { username, password, isAdmin, balance } = req.body;
  const userId = Number(req.params.id);
  if (password) {
    const hash = await bcrypt.hash(password, 10);
    await run('UPDATE users SET username=?, password=?, isAdmin=?, balance=? WHERE id=?',
      [username, hash, isAdmin ? 1 : 0, Number(balance || 0), userId]);
  } else {
    await run('UPDATE users SET username=?, isAdmin=?, balance=? WHERE id=?',
      [username, isAdmin ? 1 : 0, Number(balance || 0), userId]);
  }
  res.json({ success: true });
});

app.delete('/api/users/:id', requireAdmin, async (req, res) => {
  if (Number(req.params.id) === req.session.user.id) {
    return res.status(400).json({ error: 'Voce nao pode remover seu proprio usuario' });
  }
  await run('DELETE FROM users WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.get('/api/games', requireAuth, async (req, res) => {
  const now = new Date().toISOString();
  const { sport } = req.query;
  const params = [now];
  let sql = `SELECT * FROM games WHERE datetime(datetime) > datetime(?) AND status = 'scheduled'`;
  if (sport && sport !== 'all') {
    sql += ' AND sport = ?';
    params.push(sport);
  }
  sql += ' ORDER BY datetime(datetime) ASC';
  const games = await all(sql, params);
  res.json(games.map(game => ({
    ...game,
    marketOptionsCount: countMarketOptions(game),
    extraMarketOptionsCount: countExtraMarketOptions(game)
  })));
});

app.get('/api/games/:id/markets', requireAuth, async (req, res) => {
  const game = await get('SELECT * FROM games WHERE id=? AND datetime(datetime) > datetime(?) AND status = ?',
    [req.params.id, new Date().toISOString(), 'scheduled']);
  if (!game) return res.status(404).json({ error: 'Jogo indisponivel' });
  res.json({
    game: {
      ...game,
      marketOptionsCount: countMarketOptions(game),
      extraMarketOptionsCount: countExtraMarketOptions(game)
    },
    categories: buildGameMarkets(game)
  });
});

app.post('/api/games/sync', requireAdmin, async (req, res) => {
  const count = await syncGamesFromAPI();
  res.json({ success: true, imported: count });
});

app.post('/api/games', requireAdmin, async (req, res) => {
  const { sport, league, team1, team2, datetime, odd_win1, odd_draw, odd_win2 } = req.body;
  const result = await run(
    `INSERT INTO games (externalId, sport, league, team1, team2, datetime, odd_win1, odd_draw, odd_win2)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [`manual_${Date.now()}`, sport, league || null, team1, team2, datetime, Number(odd_win1), odd_draw || null, Number(odd_win2)]
  );
  res.status(201).json({ id: result.lastID });
});

app.put('/api/games/:id', requireAdmin, async (req, res) => {
  const { sport, league, team1, team2, datetime, odd_win1, odd_draw, odd_win2, status } = req.body;
  await run(
    `UPDATE games SET sport=?, league=?, team1=?, team2=?, datetime=?, odd_win1=?, odd_draw=?, odd_win2=?, status=? WHERE id=?`,
    [sport, league || null, team1, team2, datetime, Number(odd_win1), odd_draw || null, Number(odd_win2), status || 'scheduled', req.params.id]
  );
  res.json({ success: true });
});

app.delete('/api/games/:id', requireAdmin, async (req, res) => {
  await run('DELETE FROM games WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/bets', requireAuth, async (req, res) => {
  const gameId = Number(req.body.gameId);
  const amount = Number(req.body.amount);
  const betType = req.body.betType;
  const builderKeys = req.body.builderKeys;
  const customerName = String(req.body.customerName || '').trim();
  const customerPhone = String(req.body.customerPhone || '').trim();
  const operatorName = String(req.body.operatorName || '').trim();
  const referralUserId = Number(req.session.referralUserId || req.session.user.id);
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Valor invalido' });
  if (!customerName) return res.status(400).json({ error: 'Informe o nome do cliente' });

  const game = await get('SELECT * FROM games WHERE id=? AND datetime(datetime) > datetime(?) AND status = ?',
    [gameId, new Date().toISOString(), 'scheduled']);
  if (!game) return res.status(400).json({ error: 'Jogo indisponivel' });

  const selectedMarket = Array.isArray(builderKeys)
    ? resolveBuilderMarket(game, builderKeys)
    : findMarketOption(game, betType);
  if (!selectedMarket) return res.status(400).json({ error: 'Mercado indisponivel' });
  const finalBetType = selectedMarket.betType || betType;
  const odds = Number(selectedMarket.odds);

  const user = await get('SELECT balance FROM users WHERE id = ?', [req.session.user.id]);
  if (Number(user.balance) < amount) return res.status(400).json({ error: 'Saldo insuficiente' });

  await run('UPDATE users SET balance = balance - ? WHERE id = ?', [amount, req.session.user.id]);
  const result = await run(
    'INSERT INTO bets (userId, gameId, amount, betType, odds, createdAt, customerName, customerPhone, operatorName, referralUserId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [req.session.user.id, gameId, amount, finalBetType, odds, new Date().toISOString(), customerName, customerPhone, operatorName, referralUserId]
  );
  const updated = await get('SELECT balance FROM users WHERE id = ?', [req.session.user.id]);
  req.session.user.balance = Number(updated.balance);
  res.status(201).json({ id: result.lastID, balance: updated.balance });
});

app.get('/api/bets', requireAuth, async (req, res) => {
  const bets = await all(
    `SELECT bets.*, games.sport, games.league, games.team1, games.team2, games.datetime
     FROM bets JOIN games ON games.id = bets.gameId
     WHERE bets.userId = ? ORDER BY bets.createdAt DESC`,
    [req.session.user.id]
  );
  res.json(bets);
});

app.get('/api/features', requireAuth, (req, res) => {
  res.json({
    features: [
      { key: 'bet_builder', label: 'Criar Aposta', enabled: true },
      { key: 'early_payout', label: 'Pagamento Antecipado', enabled: true },
      { key: 'boosts', label: 'Apostas Aumentadas', enabled: true },
      { key: 'search', label: 'Busca de Jogos', enabled: true }
    ]
  });
});

app.get('/api/admin/bets', requireAdmin, async (req, res) => {
  const bets = await all(
    `SELECT
       bets.*,
       bets.userId AS betUserId,
       bets.gameId AS betGameId,
       users.username,
       referrer.username AS referralUsername,
       games.externalId,
       games.sport,
       games.league,
       games.team1,
       games.team2,
       games.datetime
     FROM bets
     JOIN users ON users.id = bets.userId
     LEFT JOIN users referrer ON referrer.id = bets.referralUserId
     JOIN games ON games.id = bets.gameId
     ORDER BY bets.createdAt DESC`
  );
  res.json(bets);
});

app.get('/api/admin/user-ledger', requireAdmin, async (req, res) => {
  const users = await all(`
    SELECT
      users.id,
      users.username,
      users.isAdmin,
      users.balance,
      users.createdAt,
      COUNT(bets.id) AS totalBets,
      COALESCE(SUM(bets.amount), 0) AS moneyIn,
      COALESCE(SUM(CASE WHEN bets.status = 'won' THEN bets.amount * bets.odds ELSE 0 END), 0) AS prizesPaid,
      COALESCE(SUM(CASE WHEN bets.status = 'pending' THEN bets.amount ELSE 0 END), 0) AS pendingMoney,
      COALESCE(SUM(CASE WHEN bets.status = 'pending' THEN bets.amount * bets.odds ELSE 0 END), 0) AS possiblePendingReturn,
      SUM(CASE WHEN bets.status = 'won' THEN 1 ELSE 0 END) AS winningBets,
      SUM(CASE WHEN bets.status = 'lost' THEN 1 ELSE 0 END) AS lostBets,
      SUM(CASE WHEN bets.status = 'pending' THEN 1 ELSE 0 END) AS pendingBets
    FROM users
    LEFT JOIN bets ON bets.userId = users.id
    GROUP BY users.id
    ORDER BY users.username
  `);

  const bets = await all(`
    SELECT
      bets.*,
      bets.userId AS betUserId,
      bets.gameId AS betGameId,
      users.username,
      referrer.username AS referralUsername,
      games.externalId,
      games.sport,
      games.league,
      games.team1,
      games.team2,
      games.datetime
    FROM bets
    JOIN users ON users.id = bets.userId
    LEFT JOIN users referrer ON referrer.id = bets.referralUserId
    JOIN games ON games.id = bets.gameId
    ORDER BY bets.createdAt DESC
  `);

  res.json(users.map(user => {
    const userBets = bets.filter(bet => Number(bet.betUserId) === Number(user.id));
    const moneyIn = Number(user.moneyIn || 0);
    const prizesPaid = Number(user.prizesPaid || 0);
    return {
      id: user.id,
      username: user.username,
      isAdmin: Boolean(user.isAdmin),
      balance: Number(user.balance || 0),
      createdAt: user.createdAt,
      totalBets: Number(user.totalBets || 0),
      moneyIn,
      prizesPaid,
      netRevenue: moneyIn - prizesPaid,
      pendingMoney: Number(user.pendingMoney || 0),
      possiblePendingReturn: Number(user.possiblePendingReturn || 0),
      winningBets: Number(user.winningBets || 0),
      lostBets: Number(user.lostBets || 0),
      pendingBets: Number(user.pendingBets || 0),
      bets: userBets.map(bet => ({
        id: bet.id,
        trackingCode: `AP-${String(bet.id).padStart(5, '0')}-U${bet.betUserId}-J${bet.betGameId}`,
        gameId: bet.betGameId,
        externalId: bet.externalId,
        sport: bet.sport,
        league: bet.league,
        team1: bet.team1,
        team2: bet.team2,
        datetime: bet.datetime,
        amount: Number(bet.amount),
        odds: Number(bet.odds),
        possibleReturn: Number(bet.amount) * Number(bet.odds),
        betType: bet.betType,
        customerName: bet.customerName,
        customerPhone: bet.customerPhone,
        operatorName: bet.operatorName,
        referralUserId: bet.referralUserId,
        referralUsername: bet.referralUsername,
        status: bet.status,
        createdAt: bet.createdAt,
        settledAt: bet.settledAt
      }))
    };
  }));
});

app.put('/api/admin/bets/:id', requireAdmin, async (req, res) => {
  const { status } = req.body;
  if (!['pending', 'won', 'lost'].includes(status)) return res.status(400).json({ error: 'Status invalido' });
  const bet = await get('SELECT * FROM bets WHERE id = ?', [req.params.id]);
  if (!bet) return res.status(404).json({ error: 'Aposta nao encontrada' });

  if (bet.status === 'pending' && status === 'won') {
    await run('UPDATE users SET balance = balance + ? WHERE id = ?', [bet.amount * bet.odds, bet.userId]);
  }
  await run('UPDATE bets SET status=?, settledAt=? WHERE id=?', [status, new Date().toISOString(), req.params.id]);
  res.json({ success: true });
});

app.post('/api/wallet/deposit', requireAdmin, async (req, res) => {
  const amount = Number(req.body.amount);
  if (!amount || amount <= 0) return res.status(400).json({ error: 'Valor invalido' });
  await run('UPDATE users SET balance = balance + ? WHERE id = ?', [amount, req.session.user.id]);
  const user = await get('SELECT balance FROM users WHERE id = ?', [req.session.user.id]);
  req.session.user.balance = Number(user.balance);
  res.json({ balance: user.balance });
});

app.post('/api/wallet/withdraw', requireAdmin, async (req, res) => {
  const amount = Number(req.body.amount);
  const user = await get('SELECT balance FROM users WHERE id = ?', [req.session.user.id]);
  if (!amount || amount <= 0 || Number(user.balance) < amount) return res.status(400).json({ error: 'Valor invalido' });
  await run('UPDATE users SET balance = balance - ? WHERE id = ?', [amount, req.session.user.id]);
  const updated = await get('SELECT balance FROM users WHERE id = ?', [req.session.user.id]);
  req.session.user.balance = Number(updated.balance);
  res.json({ balance: updated.balance });
});

app.get('/api/admin/stats', requireAdmin, async (req, res) => {
  const users = await get(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN isAdmin = 0 THEN 1 ELSE 0 END) AS regular,
      SUM(CASE WHEN isAdmin = 1 THEN 1 ELSE 0 END) AS admins,
      COALESCE(SUM(balance), 0) AS walletBalance
    FROM users
  `);
  const games = await get('SELECT COUNT(*) AS count FROM games WHERE datetime(datetime) > datetime(?)', [new Date().toISOString()]);
  const bets = await get(`
    SELECT
      COUNT(*) AS count,
      COALESCE(SUM(amount), 0) AS handle,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END), 0) AS pendingHandle,
      COALESCE(SUM(CASE WHEN status = 'won' THEN amount * odds ELSE 0 END), 0) AS prizesPaid,
      COALESCE(SUM(CASE WHEN status = 'lost' THEN amount ELSE 0 END), 0) AS keptFromLost,
      SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'won' THEN 1 ELSE 0 END) AS won,
      SUM(CASE WHEN status = 'lost' THEN 1 ELSE 0 END) AS lost
    FROM bets
  `);
  const profitable = await get(`
    SELECT COUNT(*) AS count
    FROM (
      SELECT
        users.id,
        COALESCE(SUM(CASE WHEN bets.status = 'won' THEN bets.amount * bets.odds ELSE 0 END), 0) -
        COALESCE(SUM(bets.amount), 0) AS profit
      FROM users
      LEFT JOIN bets ON bets.userId = users.id
      WHERE users.isAdmin = 0
      GROUP BY users.id
      HAVING profit > 0
    )
  `);

  const handle = Number(bets.handle || 0);
  const prizesPaid = Number(bets.prizesPaid || 0);
  const pendingHandle = Number(bets.pendingHandle || 0);

  res.json({
    users: Number(users.total || 0),
    regularUsers: Number(users.regular || 0),
    adminUsers: Number(users.admins || 0),
    profitableUsers: Number(profitable.count || 0),
    walletBalance: Number(users.walletBalance || 0),
    games: Number(games.count || 0),
    bets: Number(bets.count || 0),
    pendingBets: Number(bets.pending || 0),
    wonBets: Number(bets.won || 0),
    lostBets: Number(bets.lost || 0),
    moneyIn: Number(bets.keptFromLost || 0),
    pendingExposure: pendingHandle,
    prizesPaid,
    netRevenue: handle - prizesPaid,
    keptFromLost: Number(bets.keptFromLost || 0)
  });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

initDb().then(async () => {
  await syncGamesFromAPI();
  setInterval(syncGamesFromAPI, 1000 * 60 * 30);
  app.listen(PORT, () => console.log(`Site de apostas em http://localhost:${PORT}`));
}).catch(error => {
  console.error(error);
  process.exit(1);
});
