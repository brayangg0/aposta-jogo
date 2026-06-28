let currentUser = null;
const currentSport = 'Futebol';
let upcomingGames = [];
let searchTerm = '';
let selectedGame = null;
let selectedMarkets = [];
let activeMarketTab = 'popular';
let betslip = [];
const builderSelections = new Map();

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('');
}

function marketLabel(item) {
  return item.marketLabel || item.label || item.betType;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function filteredGames() {
  const term = searchTerm.trim().toLowerCase();
  return upcomingGames
    .filter(game => game.sport === currentSport)
    .filter(game => !term || [game.team1, game.team2, game.league, game.sport].some(value => String(value || '').toLowerCase().includes(term)));
}

function groupByDate(games) {
  return games.reduce((groups, game) => {
    const key = new Date(game.datetime).toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: 'short'
    });
    groups[key] = groups[key] || [];
    groups[key].push(game);
    return groups;
  }, {});
}

function isSelected(gameId, key) {
  return betslip.some(item => String(item.gameId) === String(gameId) && item.betType === key);
}

function builderKey(gameId) {
  return String(gameId);
}

function getBuilderKeys(gameId) {
  return builderSelections.get(builderKey(gameId)) || [];
}

function allBuilderOptions() {
  return selectedMarkets
    .filter(category => category.id !== 'criar')
    .flatMap(category => category.groups.flatMap(group => (
      group.options.map(option => ({
        ...option,
        category: category.name,
        group: group.title
      }))
    )));
}

function selectedBuilderOptions() {
  const keys = getBuilderKeys(selectedGame.id);
  return allBuilderOptions().filter(option => keys.includes(option.key));
}

function builderOdds() {
  const odds = selectedBuilderOptions().reduce((total, option) => total * Number(option.odds), 1);
  return Math.min(99, odds);
}

function baseOption(game, key) {
  if (key === 'win1') return { key, label: game.team1, odds: Number(game.odd_win1) };
  if (key === 'win2') return { key, label: game.team2, odds: Number(game.odd_win2) };
  return { key, label: 'Empate', odds: Number(game.odd_draw || 3.2) };
}

function splitStakeBySelection(stake, count) {
  const totalCents = Math.round(Number(stake || 0) * 100);
  if (!count || totalCents <= 0) return [];
  const baseCents = Math.floor(totalCents / count);
  const remainder = totalCents % count;
  return Array.from({ length: count }, (_, index) => (baseCents + (index < remainder ? 1 : 0)) / 100);
}

function totalPotentialReturn(stake) {
  const amounts = splitStakeBySelection(stake, betslip.length);
  return betslip.reduce((sum, item, index) => sum + (amounts[index] || 0) * Number(item.odds), 0);
}

function renderEventsTable() {
  const games = filteredGames();
  const root = document.getElementById('eventsTable');
  if (!games.length) {
    root.innerHTML = '<p class="message">Nenhum jogo disponivel agora.</p>';
    return;
  }

  const groups = groupByDate(games);
  root.innerHTML = Object.entries(groups).map(([date, dateGames]) => `
    <section class="event-day">
      <div class="event-row event-head">
        <strong>${date}</strong>
        <span></span>
        <span>1</span>
        <span>X</span>
        <span>2</span>
      </div>
      ${dateGames.map(game => renderEventRow(game)).join('')}
    </section>
  `).join('');
}

function renderEventRow(game) {
  const time = new Date(game.datetime).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const draw = Number(game.odd_draw || 0);
  return `
    <div class="event-row" data-open-game="${game.id}">
      <div class="event-time">${time}</div>
      <div class="event-teams">
        <div><span class="mini-shield">${initials(game.team1)}</span>${game.team1}</div>
        <div><span class="mini-shield">${initials(game.team2)}</span>${game.team2}</div>
      </div>
      <button class="table-odd ${isSelected(game.id, 'win1') ? 'selected' : ''}" type="button" data-game="${game.id}" data-key="win1">${Number(game.odd_win1).toFixed(2)}</button>
      <button class="table-odd ${isSelected(game.id, 'draw') ? 'selected' : ''}" type="button" data-game="${game.id}" data-key="draw" ${draw ? '' : 'disabled'}>${draw ? draw.toFixed(2) : '-'}</button>
      <button class="table-odd ${isSelected(game.id, 'win2') ? 'selected' : ''}" type="button" data-game="${game.id}" data-key="win2">${Number(game.odd_win2).toFixed(2)}</button>
      <button class="more-markets" type="button" data-more-game="${game.id}">${Number(game.extraMarketOptionsCount || 0)}</button>
    </div>
  `;
}

async function openGame(gameId) {
  const data = await request(`/api/games/${gameId}/markets`);
  selectedGame = data.game;
  selectedMarkets = data.categories;
  activeMarketTab = selectedMarkets[0]?.id || 'popular';
  document.getElementById('listView').classList.add('hidden');
  document.getElementById('detailView').classList.remove('hidden');
  renderGameDetail();
}

function renderGameDetail() {
  if (!selectedGame) return;
  document.getElementById('eventHero').innerHTML = `
    <div class="hero-league">${selectedGame.sport} - ${selectedGame.league || 'Liga'}</div>
    <div class="hero-match">
      <span>${selectedGame.team1}</span>
      <strong>VS</strong>
      <span>${selectedGame.team2}</span>
    </div>
    <div class="meta">${dateTime(selectedGame.datetime)}</div>
  `;

  document.getElementById('marketTabs').innerHTML = selectedMarkets.map(category => `
    <button class="market-tab ${category.id === activeMarketTab ? 'active' : ''}" type="button" data-market-tab="${category.id}">
      ${category.name}
    </button>
  `).join('');

  const category = selectedMarkets.find(item => item.id === activeMarketTab) || selectedMarkets[0];
  if (category.id === 'criar') {
    renderBuilder();
    return;
  }
  document.getElementById('marketGroups').innerHTML = category.groups.map(group => `
    <article class="market-card">
      <header>
        <div>
          <h3>${group.title}</h3>
          <div class="market-tags">${(group.tags || []).map(tag => `<span>${tag}</span>`).join('')}</div>
        </div>
        <span class="ca-chip">CA</span>
      </header>
      <div class="market-options">
        ${group.options.map(option => renderMarketOption(option)).join('')}
      </div>
    </article>
  `).join('');
}

function renderBuilder() {
  const selected = selectedBuilderOptions();
  const selectedKeys = getBuilderKeys(selectedGame.id);
  const grouped = allBuilderOptions().reduce((groups, option) => {
    groups[option.category] = groups[option.category] || [];
    groups[option.category].push(option);
    return groups;
  }, {});

  document.getElementById('marketGroups').innerHTML = `
    <section class="builder-panel">
      <div class="builder-summary">
        <div>
          <h3>Criar Aposta</h3>
          <p>Combine duas ou mais opcoes dos mercados deste jogo em uma unica aposta.</p>
        </div>
        <div class="builder-total">
          <span>${selected.length} selecoes</span>
          <strong>${selected.length ? builderOdds().toFixed(2) : '1.00'}</strong>
        </div>
      </div>
      <div class="builder-picked">
        ${selected.length ? selected.map(option => `
          <button class="builder-chip" type="button" data-builder-toggle="${option.key}">
            ${option.label} <strong>${Number(option.odds).toFixed(2)}</strong>
          </button>
        `).join('') : '<span class="meta">Escolha as opcoes abaixo para montar sua aposta.</span>'}
      </div>
      <button class="btn-place-bet builder-add" id="addBuilderBet" type="button" ${selected.length < 2 ? 'disabled' : ''}>
        Adicionar Criar Aposta ao bilhete
      </button>
    </section>
    ${Object.entries(grouped).map(([category, options]) => `
      <article class="market-card">
        <header>
          <div>
            <h3>${category}</h3>
            <div class="market-tags"><span>Criar Aposta</span></div>
          </div>
          <span class="ca-chip">CA</span>
        </header>
        <div class="market-options">
          ${options.map(option => `
            <button class="market-option ${selectedKeys.includes(option.key) ? 'selected' : ''}" type="button" data-builder-toggle="${option.key}">
              <span>${option.label}</span>
              <strong>${Number(option.odds).toFixed(2)}</strong>
            </button>
          `).join('')}
        </div>
      </article>
    `).join('')}
  `;
}

function renderMarketOption(option) {
  return `
    <button class="market-option ${isSelected(selectedGame.id, option.key) ? 'selected' : ''}" type="button"
      data-market-game="${selectedGame.id}" data-market-key="${option.key}">
      <span>${option.label}</span>
      <strong>${Number(option.odds).toFixed(2)}</strong>
    </button>
  `;
}

function selectMarket(game, option) {
  const existingIndex = betslip.findIndex(item => String(item.gameId) === String(game.id) && item.betType === option.key);
  if (existingIndex >= 0) {
    betslip.splice(existingIndex, 1);
    showToast('Palpite removido.');
  } else {
    betslip = betslip.filter(item => !(String(item.gameId) === String(game.id) && ['win1', 'draw', 'win2'].includes(item.betType)));
    betslip.push({
      gameId: game.id,
      sport: game.sport,
      league: game.league,
      team1: game.team1,
      team2: game.team2,
      betType: option.key,
      marketLabel: option.label,
      odds: Number(option.odds)
    });
    showToast(`${option.label} adicionado.`);
  }
  renderBetslip();
}

function toggleBuilderOption(key) {
  const id = builderKey(selectedGame.id);
  const keys = getBuilderKeys(selectedGame.id);
  const next = keys.includes(key) ? keys.filter(item => item !== key) : [...keys, key];
  builderSelections.set(id, next);
  renderBuilder();
}

function addBuilderToBetslip() {
  const options = selectedBuilderOptions();
  if (options.length < 2) return showToast('Escolha pelo menos duas opcoes.');

  const betType = `builder:${options.map(option => option.key).join('+')}`;
  const existingIndex = betslip.findIndex(item => String(item.gameId) === String(selectedGame.id) && item.betType === betType);
  const item = {
    gameId: selectedGame.id,
    sport: selectedGame.sport,
    league: selectedGame.league,
    team1: selectedGame.team1,
    team2: selectedGame.team2,
    betType,
    builderKeys: options.map(option => option.key),
    marketLabel: `Criar Aposta: ${options.map(option => option.label).join(' + ')}`,
    odds: Number(builderOdds().toFixed(2))
  };

  if (existingIndex >= 0) betslip[existingIndex] = item;
  else betslip.push(item);

  showToast('Criar Aposta adicionada ao bilhete.');
  renderBetslip();
}

function renderBetslip() {
  const content = document.getElementById('betslipContent');
  const summary = document.getElementById('betslipSummary');

  if (!betslip.length) {
    content.innerHTML = `
      <div class="betslip-empty">
        <strong>Seu bilhete esta vazio</strong>
        <p>Clique nas odds para adicionar palpites.</p>
      </div>
    `;
    summary.classList.add('hidden');
  } else {
    content.innerHTML = betslip.map((item, index) => `
      <div class="bet-item">
        <button class="remove-bet" type="button" data-remove="${index}" title="Remover">x</button>
        <div class="bet-info">${item.league || item.sport}</div>
        <div>${item.team1} vs ${item.team2}</div>
        <div class="meta">${marketLabel(item)}</div>
        <div class="bet-odd">Odd: ${Number(item.odds).toFixed(2)}</div>
      </div>
    `).join('');
    summary.classList.remove('hidden');
  }

  updateSummary();
  renderEventsTable();
  if (!document.getElementById('detailView').classList.contains('hidden')) renderGameDetail();
}

function updateSummary() {
  const stake = Number(document.getElementById('stakeInput').value || 0);
  const potential = totalPotentialReturn(stake);
  const button = document.getElementById('placeBetBtn');
  const hasInsufficientBalance = stake > Number(currentUser?.balance || 0);

  document.getElementById('selectionCount').textContent = String(betslip.length);
  document.getElementById('potentialWin').value = money(potential);
  button.disabled = !betslip.length || stake <= 0 || Math.round(stake * 100) < betslip.length;
  button.textContent = hasInsufficientBalance ? 'Saldo insuficiente' : 'Fazer aposta';
}

function receiptLines(receipt) {
  const header = [
    'COMPROVANTE DE APOSTA',
    `Cliente: ${receipt.customerName}`,
    receipt.customerPhone ? `Telefone: ${receipt.customerPhone}` : null,
    receipt.operatorName ? `Operador: ${receipt.operatorName}` : null,
    `Data: ${dateTime(receipt.createdAt)}`,
    `Valor total: ${money(receipt.totalStake)}`,
    `Possivel retorno: ${money(receipt.totalReturn)}`,
    ''
  ].filter(Boolean);

  const games = receipt.items.flatMap(item => [
    `ID: ${item.trackingCode}`,
    `Jogo: ${item.team1} vs ${item.team2}`,
    `Liga: ${item.league || item.sport || '-'}`,
    `Data do jogo: ${dateTime(item.datetime)}`,
    `Mercado: ${marketLabel(item)}`,
    `Valor: ${money(item.amount)} | Odd: ${Number(item.odds).toFixed(2)} | Cliente recebe: ${money(item.possibleReturn)}`,
    ''
  ]);

  return [...header, ...games];
}

function buildReceiptHtml(receipt) {
  return `
    <!doctype html>
    <html lang="pt-BR">
    <head>
      <meta charset="utf-8">
      <title>Comprovante ${escapeHtml(receipt.code)}</title>
      <style>
        * { box-sizing: border-box; }
        body { margin: 0; padding: 28px; font-family: Arial, sans-serif; color: #111; background: #fff; }
        .receipt { max-width: 760px; margin: 0 auto; border: 1px solid #ddd; padding: 24px; }
        .top { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #111; padding-bottom: 14px; }
        h1 { margin: 0; font-size: 24px; }
        .code { text-align: right; font-weight: 700; }
        .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin: 18px 0; }
        .box { border: 1px solid #ddd; padding: 10px; min-height: 58px; }
        .box span { display: block; color: #666; font-size: 11px; text-transform: uppercase; font-weight: 700; }
        .box strong { display: block; margin-top: 5px; font-size: 15px; }
        table { width: 100%; border-collapse: collapse; margin-top: 16px; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; vertical-align: top; }
        th { background: #f2f2f2; text-transform: uppercase; }
        .total { margin-top: 18px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
        .total .box strong { font-size: 20px; }
        .note { margin-top: 18px; color: #555; font-size: 11px; }
        @media print {
          body { padding: 0; }
          .receipt { border: 0; }
        }
      </style>
    </head>
    <body>
      <main class="receipt">
        <div class="top">
          <div>
            <h1>Comprovante de aposta</h1>
            <p>Pre-jogo - Futebol</p>
          </div>
          <div class="code">
            <div>${escapeHtml(receipt.code)}</div>
            <div>${escapeHtml(dateTime(receipt.createdAt))}</div>
          </div>
        </div>

        <section class="grid">
          <div class="box"><span>Cliente</span><strong>${escapeHtml(receipt.customerName)}</strong></div>
          <div class="box"><span>Telefone</span><strong>${escapeHtml(receipt.customerPhone || '-')}</strong></div>
          <div class="box"><span>Operador</span><strong>${escapeHtml(receipt.operatorName || '-')}</strong></div>
          <div class="box"><span>Selecoes</span><strong>${receipt.items.length}</strong></div>
        </section>

        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Jogo</th>
              <th>Mercado</th>
              <th>Valor</th>
              <th>Odd</th>
              <th>Cliente recebe</th>
            </tr>
          </thead>
          <tbody>
            ${receipt.items.map(item => `
              <tr>
                <td>${escapeHtml(item.trackingCode)}</td>
                <td>
                  <strong>${escapeHtml(item.team1)} vs ${escapeHtml(item.team2)}</strong><br>
                  ${escapeHtml(item.league || item.sport || '-')}<br>
                  ${escapeHtml(dateTime(item.datetime))}
                </td>
                <td>${escapeHtml(marketLabel(item))}</td>
                <td>${escapeHtml(money(item.amount))}</td>
                <td>${Number(item.odds).toFixed(2)}</td>
                <td>${escapeHtml(money(item.possibleReturn))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <section class="total">
          <div class="box"><span>Valor total</span><strong>${escapeHtml(money(receipt.totalStake))}</strong></div>
          <div class="box"><span>Possivel retorno</span><strong>${escapeHtml(money(receipt.totalReturn))}</strong></div>
        </section>
        <p class="note">Comprovante gerado automaticamente. Use a janela de impressao para salvar como PDF.</p>
      </main>
      <script>
        window.addEventListener('load', () => {
          window.focus();
          window.print();
        });
      </script>
    </body>
    </html>
  `;
}

function openReceiptPdf(receipt) {
  const popup = window.open('', '_blank', 'width=900,height=700');
  if (!popup) {
    showToast('Permita pop-ups para salvar o comprovante em PDF.');
    return;
  }
  popup.document.open();
  popup.document.write(buildReceiptHtml(receipt));
  popup.document.close();
}

function askWhatsAppExport(receipt) {
  if (!confirm('Deseja exportar este jogo para o WhatsApp?')) return;
  const text = receiptLines(receipt).join('\n');
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
}

async function copyReferralLink() {
  if (!currentUser?.referralCode) currentUser = await loadSession();
  const link = `${location.origin}/r/${currentUser.referralCode}`;
  await navigator.clipboard.writeText(link);
  showToast('Link copiado.');
}

async function placeBet() {
  const stake = Number(document.getElementById('stakeInput').value || 0);
  const customerName = document.getElementById('ticketName').value.trim();
  const customerPhone = document.getElementById('ticketPhone').value.trim();
  const operatorName = document.getElementById('ticketOperator').value.trim();
  if (!betslip.length) return showToast('Adicione pelo menos um palpite.');
  if (!stake || stake <= 0) return showToast('Informe um valor valido.');
  if (stake > Number(currentUser.balance)) return showToast('Saldo insuficiente.');
  if (!customerName) return showToast('Informe o nome do cliente.');
  if (Math.round(stake * 100) < betslip.length) return showToast('Informe pelo menos R$ 0,01 por selecao.');

  const stakeAmounts = splitStakeBySelection(stake, betslip.length);
  try {
    const createdAt = new Date().toISOString();
    const receiptItems = [];
    for (const [index, item] of betslip.entries()) {
      const amount = stakeAmounts[index];
      const result = await request('/api/bets', {
        method: 'POST',
        body: JSON.stringify({
          gameId: item.gameId,
          amount,
          betType: item.betType,
          builderKeys: item.builderKeys,
          customerName,
          customerPhone,
          operatorName
        })
      });
      receiptItems.push({
        ...item,
        id: result.id,
        amount,
        possibleReturn: amount * Number(item.odds),
        trackingCode: `AP-${String(result.id).padStart(5, '0')}-U${currentUser.id}-J${item.gameId}`
      });
    }
    const receipt = {
      code: receiptItems.map(item => item.trackingCode).join(' / '),
      customerName,
      customerPhone,
      operatorName,
      createdAt,
      totalStake: stakeAmounts.reduce((sum, amount) => sum + amount, 0),
      totalReturn: receiptItems.reduce((sum, item) => sum + item.possibleReturn, 0),
      items: receiptItems
    };
    betslip = [];
    document.getElementById('stakeInput').value = '';
    document.getElementById('ticketName').value = '';
    document.getElementById('ticketPhone').value = '';
    document.getElementById('ticketOperator').value = '';
    currentUser = await loadSession();
    renderBetslip();
    showToast('Aposta registrada com sucesso.');
    openReceiptPdf(receipt);
    setTimeout(() => askWhatsAppExport(receipt), 300);
  } catch (err) {
    showToast(err.message);
  }
}

function showToast(message) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 2800);
}

async function loadGames() {
  currentUser = await loadSession();
  upcomingGames = await request(`/api/games?sport=${encodeURIComponent(currentSport)}`);
  renderEventsTable();
  renderBetslip();
}

document.addEventListener('click', event => {
  const tableOdd = event.target.closest('.table-odd');
  if (tableOdd && !tableOdd.disabled) {
    event.stopPropagation();
    const game = upcomingGames.find(item => String(item.id) === String(tableOdd.dataset.game));
    selectMarket(game, baseOption(game, tableOdd.dataset.key));
  }

  const more = event.target.closest('[data-more-game]');
  if (more) {
    event.stopPropagation();
    openGame(more.dataset.moreGame).catch(err => showToast(err.message));
  }

  const row = event.target.closest('[data-open-game]');
  if (row && !event.target.closest('button')) {
    openGame(row.dataset.openGame).catch(err => showToast(err.message));
  }

  const remove = event.target.closest('[data-remove]');
  if (remove) {
    betslip.splice(Number(remove.dataset.remove), 1);
    renderBetslip();
  }

  const marketTab = event.target.closest('[data-market-tab]');
  if (marketTab) {
    activeMarketTab = marketTab.dataset.marketTab;
    renderGameDetail();
  }

  const marketOption = event.target.closest('[data-market-key]');
  if (marketOption) {
    const category = selectedMarkets.find(item => item.id === activeMarketTab);
    const option = category.groups.flatMap(group => group.options).find(item => item.key === marketOption.dataset.marketKey);
    selectMarket(selectedGame, option);
  }

  const builderToggle = event.target.closest('[data-builder-toggle]');
  if (builderToggle) {
    toggleBuilderOption(builderToggle.dataset.builderToggle);
  }

  if (event.target.closest('#addBuilderBet')) {
    addBuilderToBetslip();
  }
});

document.getElementById('backToList').addEventListener('click', () => {
  document.getElementById('detailView').classList.add('hidden');
  document.getElementById('listView').classList.remove('hidden');
});
document.getElementById('stakeInput').addEventListener('input', updateSummary);
document.getElementById('gameSearch').addEventListener('input', event => {
  searchTerm = event.target.value;
  renderEventsTable();
});
document.getElementById('placeBetBtn').addEventListener('click', placeBet);
document.getElementById('copyReferralLink').addEventListener('click', () => {
  copyReferralLink().catch(err => showToast(err.message));
});
document.getElementById('clearBetslipBtn').addEventListener('click', () => {
  betslip = [];
  document.getElementById('stakeInput').value = '';
  renderBetslip();
});
document.getElementById('menuBtn').addEventListener('click', () => {
  document.getElementById('navLinks').classList.toggle('mobile-open');
});

loadGames().catch(() => location.href = '/');
