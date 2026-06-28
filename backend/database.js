const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');

const db = new sqlite3.Database(path.join(__dirname, 'db.sqlite'));

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

async function initDb() {
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    isAdmin INTEGER DEFAULT 0,
    referralCode TEXT UNIQUE,
    balance REAL DEFAULT 0,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  await run(`CREATE TABLE IF NOT EXISTS games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    externalId TEXT UNIQUE,
    sport TEXT NOT NULL,
    league TEXT,
    team1 TEXT NOT NULL,
    team2 TEXT NOT NULL,
    datetime TEXT NOT NULL,
    odd_win1 REAL NOT NULL,
    odd_draw REAL,
    odd_win2 REAL NOT NULL,
    status TEXT DEFAULT 'scheduled'
  )`);

  await run(`CREATE TABLE IF NOT EXISTS bets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL,
    gameId INTEGER NOT NULL,
    amount REAL NOT NULL,
    betType TEXT NOT NULL,
    odds REAL NOT NULL,
    status TEXT DEFAULT 'pending',
    createdAt TEXT NOT NULL,
    settledAt TEXT,
    customerName TEXT,
    customerPhone TEXT,
    operatorName TEXT,
    referralUserId INTEGER,
    FOREIGN KEY(userId) REFERENCES users(id),
    FOREIGN KEY(gameId) REFERENCES games(id)
  )`);

  const userColumns = await all('PRAGMA table_info(users)');
  const userColumnNames = userColumns.map(column => column.name);
  if (!userColumnNames.includes('referralCode')) await run('ALTER TABLE users ADD COLUMN referralCode TEXT');

  const betColumns = await all('PRAGMA table_info(bets)');
  const columnNames = betColumns.map(column => column.name);
  if (!columnNames.includes('customerName')) await run('ALTER TABLE bets ADD COLUMN customerName TEXT');
  if (!columnNames.includes('customerPhone')) await run('ALTER TABLE bets ADD COLUMN customerPhone TEXT');
  if (!columnNames.includes('operatorName')) await run('ALTER TABLE bets ADD COLUMN operatorName TEXT');
  if (!columnNames.includes('referralUserId')) await run('ALTER TABLE bets ADD COLUMN referralUserId INTEGER');

  const admin = await get('SELECT id FROM users WHERE username = ?', ['admin']);
  if (!admin) {
    const password = await bcrypt.hash('admin123', 10);
    await run('INSERT INTO users (username, password, isAdmin, balance) VALUES (?, ?, 1, 500)', ['admin', password]);
  }

  const usersWithoutCode = await all('SELECT id, username FROM users WHERE referralCode IS NULL OR referralCode = ""');
  for (const user of usersWithoutCode) {
    await run('UPDATE users SET referralCode = ? WHERE id = ?', [`u${user.id}-${String(user.username).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'user'}`, user.id]);
  }
}

module.exports = { db, run, get, all, initDb };
