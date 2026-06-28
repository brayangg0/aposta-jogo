async function showTab(name) {
  document.querySelectorAll('.admin-section').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.admin-tabs button').forEach(el => el.classList.toggle('active', el.dataset.tab === name));
  document.getElementById(name).classList.remove('hidden');
  if (name === 'stats') await loadStats();
  if (name === 'users') await loadUsers();
  if (name === 'ledger') await loadUserLedger();
  if (name === 'games') await loadGamesAdmin();
  if (name === 'bets') await loadBetsAdmin();
  if (name === 'test') await loadTestPanel();
}

setInterval(() => {
  const betsSection = document.getElementById('bets');
  if (betsSection && !betsSection.classList.contains('hidden')) {
    loadBetsAdmin().catch(() => {});
  }
}, 7000);

async function loadUserLedger() {
  const users = await request('/api/admin/user-ledger');
  const root = document.getElementById('ledger');
  root.innerHTML = `
    <div class="owner-hero">
      <div>
        <span class="hero-kicker">Controle por usuario</span>
        <h1>Jogos, entradas e vencedoras</h1>
        <p>Acompanhe tudo separado por cada usuario criado no sistema.</p>
      </div>
      <button class="secondary" id="refreshLedger" type="button" style="width:auto">Atualizar</button>
    </div>
    <div id="ledgerList"></div>
  `;

  const list = document.getElementById('ledgerList');
  list.innerHTML = users.length ? '' : '<p class="message">Nenhum usuario encontrado.</p>';

  users.forEach(user => {
    const el = document.createElement('article');
    el.className = 'user-ledger-card';
    el.innerHTML = `
      <details ${user.totalBets ? 'open' : ''}>
        <summary class="ledger-user-summary">
          <div class="ledger-user-main">
            <strong>#${user.id} ${user.username}</strong>
            <span>${user.isAdmin ? 'Administrador' : 'Usuario comum'} | criado em ${dateTime(user.createdAt)}</span>
          </div>
          <div class="ledger-user-stats">
            <div><span>Entrou</span><strong>${money(user.moneyIn)}</strong></div>
            <div><span>Premios</span><strong>${money(user.prizesPaid)}</strong></div>
            <div><span>Vencedoras</span><strong>${user.winningBets}</strong></div>
            <div><span>Pendentes</span><strong>${user.pendingBets}</strong></div>
            <div><span>Saldo</span><strong>${money(user.balance)}</strong></div>
            <div class="ledger-net ${user.netRevenue >= 0 ? 'positive' : 'negative'}"><span>Liquido</span><strong>${money(user.netRevenue)}</strong></div>
          </div>
        </summary>

        <div class="ledger-bets">
          ${user.bets.length ? user.bets.map(bet => `
            <div class="ledger-bet-row">
              <div class="ledger-bet-main">
                <strong>${bet.trackingCode}</strong>
                <span>${bet.team1} vs ${bet.team2}</span>
                <small>Jogo interno #${bet.gameId} | API: ${bet.externalId || 'manual'} | ${bet.league || bet.sport || ''}</small>
                <small>Cliente: ${bet.customerName || '-'} | Telefone: ${bet.customerPhone || '-'} | Operador: ${bet.operatorName || '-'}</small>
                <small>Origem do link: ${bet.referralUsername || '-'}</small>
              </div>
              <div class="ledger-bet-market"><span>Mercado</span><strong>${formatBetType(bet.betType)}</strong></div>
              <div><span>Valor</span><strong>${money(bet.amount)}</strong></div>
              <div><span>Retorno</span><strong>${money(bet.possibleReturn)}</strong></div>
              <div><span>Status</span><strong class="status ${bet.status}">${formatStatus(bet.status)}</strong></div>
              <div><span>Aposta</span><strong>${dateTime(bet.createdAt)}</strong></div>
            </div>
          `).join('') : '<p class="message">Este usuario ainda nao fez apostas.</p>'}
        </div>
      </details>
    `;
    list.appendChild(el);
  });
}

function formatBetType(type) {
  if (!type) return '';
  if (type.startsWith('builder:')) {
    const items = type.replace('builder:', '').split('+');
    return `Criar Aposta (${items.length} selecoes)`;
  }
  const labels = {
    win1: 'Vitoria do time 1',
    draw: 'Empate',
    win2: 'Vitoria do time 2',
    adj_win1: 'Vitoria time 1 - preco ajustado',
    adj_draw: 'Empate - preco ajustado',
    adj_win2: 'Vitoria time 2 - preco ajustado'
  };
  return labels[type] || type;
}

function formatStatus(status) {
  const labels = {
    pending: 'Pendente',
    won: 'Ganha',
    lost: 'Perdida'
  };
  return labels[status] || status;
}

function formatBetMonitorStatus(status) {
  const labels = {
    pending: 'Em aberto',
    won: 'Premio pago',
    lost: 'Entrada confirmada'
  };
  return labels[status] || status;
}

function referralLink(user) {
  return `${location.origin}/r/${user.referralCode}`;
}

async function loadStats() {
  const stats = await request('/api/admin/stats');
  document.getElementById('stats').innerHTML = `
    <div class="owner-hero">
      <div>
        <span class="hero-kicker">Dashboard do dono</span>
        <h1>Resumo financeiro</h1>
        <p>Acompanhe usuarios, apostas, entrada de dinheiro e premios pagos.</p>
      </div>
      <div class="owner-net positive">
        <span>Total que entrou</span>
        <strong>${money(stats.moneyIn)}</strong>
      </div>
    </div>

    <div class="finance-strip">
      <article class="finance-card in">
        <span>Total que entrou</span>
        <strong>${money(stats.moneyIn)}</strong>
        <small>Apostas perdidas ja confirmadas</small>
      </article>
      <article class="finance-card pending">
        <span>Valor pendente a entrar</span>
        <strong>${money(stats.pendingExposure)}</strong>
        <small>Apostas pendentes aguardando resultado</small>
      </article>
      <article class="finance-card out">
        <span>Total que saiu</span>
        <strong>${money(stats.prizesPaid)}</strong>
        <small>Premios pagos em apostas ganhas</small>
      </article>
    </div>

    <div class="owner-grid">
      <article class="owner-card">
        <span>Usuarios criados</span>
        <strong>${stats.users}</strong>
        <small>${stats.regularUsers} comuns | ${stats.adminUsers} admins</small>
      </article>
      <article class="owner-card">
        <span>Usuarios faturando</span>
        <strong>${stats.profitableUsers}</strong>
        <small>Usuarios comuns com lucro positivo</small>
      </article>
      <article class="owner-card">
        <span>Resultado depois dos premios</span>
        <strong>${money(stats.netRevenue)}</strong>
        <small>Entradas menos premios pagos</small>
      </article>
      <article class="owner-card">
        <span>Apostas pendentes</span>
        <strong>${stats.pendingBets}</strong>
        <small>Exposicao atual: ${money(stats.pendingExposure)}</small>
      </article>
      <article class="owner-card">
        <span>Saldo nas carteiras</span>
        <strong>${money(stats.walletBalance)}</strong>
        <small>Soma dos saldos dos usuarios</small>
      </article>
      <article class="owner-card">
        <span>Jogos futuros</span>
        <strong>${stats.games}</strong>
        <small>Disponiveis para aposta</small>
      </article>
      <article class="owner-card">
        <span>Total de apostas</span>
        <strong>${stats.bets}</strong>
        <small>${stats.wonBets} ganhas | ${stats.lostBets} perdidas</small>
      </article>
    </div>
  `;
}

async function loadUsers() {
  const users = await request('/api/users');
  userList.innerHTML = '';
  users.forEach(user => {
    const el = document.createElement('article');
    el.className = 'card';
    el.innerHTML = `
      <div class="row"><strong>${user.username}</strong><span>${money(user.balance)}</span></div>
      <p class="meta">${user.isAdmin ? 'Administrador' : 'Usuario comum'}</p>
      <div class="share-link-box">
        <span>Link proprio</span>
        <strong>${referralLink(user)}</strong>
        <button class="secondary" type="button" data-copy-ref="${user.id}">Copiar link</button>
      </div>
      <div class="balance-tools">
        <input type="number" min="0.01" step="0.01" placeholder="Valor para adicionar" data-balance-input="${user.id}">
        <button type="button" data-add-balance="${user.id}">Adicionar ao saldo</button>
      </div>
      <button class="danger" data-delete-user="${user.id}">Remover</button>
    `;
    userList.appendChild(el);
  });
}

async function loadGamesAdmin() {
  const games = await request('/api/games');
  gameList.innerHTML = games.length ? '' : '<p class="message">Nenhum jogo cadastrado.</p>';
  games.forEach(game => {
    const el = document.createElement('article');
    el.className = 'card';
    el.innerHTML = `
      <div class="meta">${game.sport}${game.league ? ` - ${game.league}` : ''}</div>
      <div class="teams">${game.team1} vs ${game.team2}</div>
      <p class="meta">${dateTime(game.datetime)}</p>
      <p>Odds: ${game.odd_win1} ${game.odd_draw ? `/ ${game.odd_draw}` : ''} / ${game.odd_win2}</p>
      <button class="danger" data-delete-game="${game.id}">Remover</button>
    `;
    gameList.appendChild(el);
  });
}

async function loadBetsAdmin() {
  const bets = await request('/api/admin/bets');
  const root = document.getElementById('bets');
  root.innerHTML = `
    <div class="owner-hero">
      <div>
        <span class="hero-kicker">Acompanhamento em tempo real</span>
        <h1>Apostas dos usuarios</h1>
        <p>ID, usuario, jogo, valor apostado e retorno possivel.</p>
      </div>
      <button class="secondary" id="refreshBets" type="button" style="width:auto">Atualizar</button>
    </div>
    <div id="betsList"></div>
  `;
  const list = document.getElementById('betsList');
  list.innerHTML = bets.length ? '' : '<p class="message">Nenhuma aposta registrada.</p>';
  bets.forEach(bet => {
    const el = document.createElement('article');
    const possibleReturn = Number(bet.amount) * Number(bet.odds);
    const trackingCode = `AP-${String(bet.id).padStart(5, '0')}-U${bet.betUserId}-J${bet.betGameId}`;
    el.className = 'bet-monitor-card';
    el.innerHTML = `
      <div class="bet-monitor-head">
        <div>
          <strong>${trackingCode}</strong>
          <small>Usuario #${bet.betUserId} - ${bet.username}</small>
        </div>
        <span class="monitor-state ${bet.status}">${formatBetMonitorStatus(bet.status)}</span>
      </div>

      <div class="bet-monitor-sections">
        <section>
          <h3>Cliente</h3>
          <div class="bet-monitor-grid three">
            <div><span>Nome</span><strong>${bet.customerName || '-'}</strong></div>
            <div><span>Telefone</span><strong>${bet.customerPhone || '-'}</strong></div>
            <div><span>Operador</span><strong>${bet.operatorName || '-'}</strong></div>
            <div><span>Origem do link</span><strong>${bet.referralUsername || '-'}</strong></div>
          </div>
        </section>

        <section>
          <h3>Jogo</h3>
          <div class="bet-monitor-grid">
            <div><span>Partida</span><strong>${bet.team1} vs ${bet.team2}</strong><small>${bet.sport || ''}${bet.league ? ` - ${bet.league}` : ''}</small></div>
            <div><span>Mercado</span><strong>${formatBetType(bet.betType)}</strong></div>
            <div><span>ID interno</span><strong>#${bet.betGameId}</strong></div>
            <div><span>ID da API</span><strong>${bet.externalId || 'manual'}</strong></div>
          </div>
        </section>

        <section>
          <h3>Valores</h3>
          <div class="bet-monitor-grid four">
            <div><span>Valor apostado</span><strong>${money(bet.amount)}</strong></div>
            <div><span>Odd</span><strong>${Number(bet.odds).toFixed(2)}</strong></div>
            <div><span>Cliente recebe</span><strong>${money(possibleReturn)}</strong></div>
            <div><span>Aposta feita em</span><strong>${dateTime(bet.createdAt)}</strong></div>
          </div>
        </section>

        <section>
          <h3>Controle</h3>
          <div class="bet-monitor-grid">
            <div><span>ID da aposta</span><strong>#${bet.id}</strong></div>
            <div><span>Data do jogo</span><strong>${dateTime(bet.datetime)}</strong></div>
          </div>
        </section>
      </div>
    `;
    list.appendChild(el);
  });
}

async function loadTestPanel() {
  const bets = await request('/api/admin/bets');
  const pending = bets.filter(bet => bet.status === 'pending');
  const root = document.getElementById('test');
  root.innerHTML = `
    <div class="owner-hero test-hero">
      <div>
        <span class="hero-kicker">Modo de teste</span>
        <h1>Liquidar apostas</h1>
        <p>Use esta area para simular resultado: marcar aposta como vencedora ou perdedora.</p>
      </div>
      <button class="secondary" id="refreshTest" type="button" style="width:auto">Atualizar</button>
    </div>
    <div id="testList"></div>
  `;

  const list = document.getElementById('testList');
  list.innerHTML = pending.length ? '' : '<p class="message">Nenhuma aposta pendente para teste.</p>';

  pending.forEach(bet => {
    const possibleReturn = Number(bet.amount) * Number(bet.odds);
    const trackingCode = `AP-${String(bet.id).padStart(5, '0')}-U${bet.betUserId}-J${bet.betGameId}`;
    const el = document.createElement('article');
    el.className = 'test-settle-card';
    el.innerHTML = `
      <div class="test-settle-main">
        <strong>${trackingCode}</strong>
        <span>${bet.username} | ${bet.team1} vs ${bet.team2}</span>
        <small>Cliente: ${bet.customerName || '-'} | Telefone: ${bet.customerPhone || '-'} | Operador: ${bet.operatorName || '-'}</small>
        <small>Origem do link: ${bet.referralUsername || '-'}</small>
        <small>${formatBetType(bet.betType)} | Apostou ${money(bet.amount)} | Retorno ${money(possibleReturn)}</small>
      </div>
      <div class="test-settle-actions">
        <button data-test-bet="${bet.id}" data-test-status="won">Marcar vencedora</button>
        <button class="danger" data-test-bet="${bet.id}" data-test-status="lost">Marcar perdedora</button>
      </div>
    `;
    list.appendChild(el);
  });
}

document.querySelectorAll('.admin-tabs button').forEach(button => {
  button.addEventListener('click', () => showTab(button.dataset.tab).catch(err => alert(err.message)));
});

userForm.addEventListener('submit', async event => {
  event.preventDefault();
  await request('/api/users', {
    method: 'POST',
    body: JSON.stringify({
      username: uUsername.value,
      password: uPassword.value,
      balance: uBalance.value,
      isAdmin: Boolean(uAdmin.value)
    })
  });
  userForm.reset();
  await loadUsers();
});

gameForm.addEventListener('submit', async event => {
  event.preventDefault();
  await request('/api/games', {
    method: 'POST',
    body: JSON.stringify({
      sport: gSport.value,
      league: gLeague.value,
      team1: gTeam1.value,
      team2: gTeam2.value,
      datetime: new Date(gDatetime.value).toISOString(),
      odd_win1: gOdd1.value,
      odd_draw: gDraw.value || null,
      odd_win2: gOdd2.value
    })
  });
  gameForm.reset();
  await loadGamesAdmin();
});

document.addEventListener('click', async event => {
  const copyRef = event.target.closest('[data-copy-ref]');
  if (copyRef) {
    const users = await request('/api/users');
    const user = users.find(item => String(item.id) === String(copyRef.dataset.copyRef));
    if (!user) return alert('Usuario nao encontrado.');
    await navigator.clipboard.writeText(referralLink(user));
    alert('Link copiado.');
  }

  const deleteUser = event.target.closest('[data-delete-user]');
  if (deleteUser && confirm('Remover usuario?')) {
    await request(`/api/users/${deleteUser.dataset.deleteUser}`, { method: 'DELETE' });
    await loadUsers();
  }

  const deleteGame = event.target.closest('[data-delete-game]');
  if (deleteGame && confirm('Remover jogo?')) {
    await request(`/api/games/${deleteGame.dataset.deleteGame}`, { method: 'DELETE' });
    await loadGamesAdmin();
  }

  const addBalance = event.target.closest('[data-add-balance]');
  if (addBalance) {
    const userId = addBalance.dataset.addBalance;
    const input = document.querySelector(`[data-balance-input="${userId}"]`);
    const amount = Number(input.value || 0);
    if (!amount || amount <= 0) return alert('Informe um valor valido.');
    const users = await request('/api/users');
    const user = users.find(item => String(item.id) === String(userId));
    if (!user) return alert('Usuario nao encontrado.');
    await request(`/api/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({
        username: user.username,
        isAdmin: user.isAdmin,
        balance: Number(user.balance) + amount
      })
    });
    await loadUsers();
  }

  const bet = event.target.closest('[data-bet]');
  if (bet) {
    await request(`/api/admin/bets/${bet.dataset.bet}`, {
      method: 'PUT',
      body: JSON.stringify({ status: bet.dataset.status })
    });
    await loadBetsAdmin();
  }

  if (event.target.closest('#refreshBets')) {
    await loadBetsAdmin();
  }

  if (event.target.closest('#refreshLedger')) {
    await loadUserLedger();
  }

  if (event.target.closest('#refreshTest')) {
    await loadTestPanel();
  }

  const testBet = event.target.closest('[data-test-bet]');
  if (testBet) {
    const status = testBet.dataset.testStatus;
    const label = status === 'won' ? 'vencedora' : 'perdedora';
    if (!confirm(`Confirmar aposta como ${label}?`)) return;
    await request(`/api/admin/bets/${testBet.dataset.testBet}`, {
      method: 'PUT',
      body: JSON.stringify({ status })
    });
    await loadTestPanel();
  }
});

syncGames.addEventListener('click', async () => {
  const result = await request('/api/games/sync', { method: 'POST' });
  alert(`${result.imported} jogos sincronizados.`);
  await loadGamesAdmin();
});

reloadGames.addEventListener('click', () => loadGamesAdmin().catch(err => alert(err.message)));

loadSession()
  .then(user => {
    if (!user.isAdmin) location.href = '/dashboard.html';
    return showTab('stats');
  })
  .catch(() => location.href = '/');
