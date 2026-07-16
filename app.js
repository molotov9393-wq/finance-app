/* ===== Константы ===== */
const STORAGE_KEY = 'moi-finansy-data';
const GOAL_AMOUNT = 1000000;

const CATEGORIES = {
  food: { icon: '🍔', label: 'Еда' },
  transport: { icon: '🚗', label: 'Транспорт' },
  home: { icon: '🏠', label: 'Дом' },
  shopping: { icon: '🛍', label: 'Покупки' },
  entertainment: { icon: '🎮', label: 'Развлечения' },
  health: { icon: '💊', label: 'Здоровье' },
  other: { icon: '📦', label: 'Другое' }
};

/* ===== Состояние ===== */
let state = loadState();
let currentModalAction = null;
let selectedCategory = 'food';

/* ===== Инициализация ===== */
document.addEventListener('DOMContentLoaded', () => {
  registerServiceWorker();
  initUI();
  renderAll();
});

function getDefaultState() {
  return {
    savings: 0,
    totalExpenses: 0,
    totalEntered: 0,
    initialAmount: 0,
    goal: GOAL_AMOUNT,
    history: [],
    categoryExpenses: {}
  };
}

/* ===== LocalStorage ===== */
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const state = { ...getDefaultState(), ...parsed };

      // Миграция: восстановить первоначальную сумму из старых данных
      if (state.initialAmount === 0 && parsed.balance > 0) {
        state.initialAmount = parsed.balance + (parsed.savings || 0) + (parsed.totalExpenses || 0);
      }

      return state;
    }
  } catch (e) {
    console.error('Ошибка загрузки данных:', e);
  }
  return getDefaultState();
}

function saveState() {
  try {
    const data = { ...state };
    delete data.balance;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Ошибка сохранения данных:', e);
    showToast('Ошибка сохранения данных');
  }
}

/* ===== Service Worker ===== */
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./service-worker.js').catch(err => {
      console.warn('Service Worker не зарегистрирован:', err);
    });
  }
}

/* ===== UI Init ===== */
function initUI() {
  setCurrentDate();

  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.nav));
  });

  document.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => openModal(btn.dataset.action));
  });

  document.getElementById('modalClose').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('modalSubmit').addEventListener('click', handleModalSubmit);
}

function setCurrentDate() {
  const el = document.getElementById('currentDate');
  const now = new Date();
  const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  el.textContent = now.toLocaleDateString('ru-RU', options);
}

/* ===== Навигация ===== */
function navigateTo(screen) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('screen--active'));
  document.getElementById(`screen-${screen}`).classList.add('screen--active');

  document.querySelectorAll('.bottom-nav__item').forEach(item => {
    item.classList.toggle('bottom-nav__item--active', item.dataset.nav === screen);
  });

  if (screen === 'history') renderHistory();
  if (screen === 'stats') renderStats();
}

/* ===== Форматирование ===== */
function formatMoney(amount) {
  const abs = Math.abs(Math.round(amount));
  return abs.toLocaleString('ru-RU') + ' ₽';
}

function formatSignedMoney(amount, positive) {
  const sign = positive ? '+' : '-';
  return sign + formatMoney(amount);
}

function getBalance() {
  return state.initialAmount - state.savings - state.totalExpenses;
}

function getProgressPercent() {
  return Math.min(100, (state.savings / state.goal) * 100);
}

function getRemainder() {
  return getBalance();
}

/* ===== Рендеринг ===== */
function renderAll() {
  renderDashboard();
}

function renderDashboard() {
  document.getElementById('displayBalance').textContent = formatMoney(getBalance());
  document.getElementById('displaySavings').textContent = formatMoney(state.savings);
  document.getElementById('displayExpenses').textContent = formatMoney(state.totalExpenses);
  document.getElementById('displayGoal').textContent = formatMoney(state.goal);

  const percent = getProgressPercent();
  document.getElementById('displayProgress').textContent = percent.toFixed(1).replace('.0', '') + '%';
  document.getElementById('progressFill').style.width = Math.max(percent, 0.5) + '%';
}

function renderHistory() {
  const container = document.getElementById('historyList');

  if (state.history.length === 0) {
    container.innerHTML = '<p class="empty-state">История пуста</p>';
    return;
  }

  const grouped = {};
  state.history.forEach(item => {
    const dateKey = item.date;
    if (!grouped[dateKey]) grouped[dateKey] = [];
    grouped[dateKey].push(item);
  });

  const sortedDates = Object.keys(grouped).sort((a, b) => new Date(b) - new Date(a));

  container.innerHTML = sortedDates.map(dateKey => {
    const items = grouped[dateKey].reverse();
    const dateLabel = formatHistoryDate(dateKey);

    const itemsHtml = items.map(item => {
      const isPositive = item.type === 'deposit';
      const icon = getHistoryIcon(item);
      const label = getHistoryLabel(item);
      const amountClass = isPositive ? 'history-item__amount--positive' : 'history-item__amount--negative';
      const sign = isPositive;

      return `
        <div class="history-item">
          <span class="history-item__icon">${icon}</span>
          <div class="history-item__info">
            <div class="history-item__label">${label}</div>
            <div class="history-item__time">${item.time || ''}</div>
          </div>
          <span class="history-item__amount ${amountClass}">${formatSignedMoney(item.amount, sign)}</span>
        </div>
      `;
    }).join('');

    return `
      <div class="history-group">
        <div class="history-group__date">${dateLabel}</div>
        ${itemsHtml}
      </div>
    `;
  }).join('');
}

function formatHistoryDate(dateStr) {
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getHistoryIcon(item) {
  if (item.type === 'deposit') return '💵';
  if (item.type === 'save') return '🏦';
  if (item.type === 'expense' && item.category) return CATEGORIES[item.category]?.icon || '📦';
  return '📋';
}

function getHistoryLabel(item) {
  if (item.type === 'deposit') return 'Введено';
  if (item.type === 'save') return 'Отложено';
  if (item.type === 'expense') return CATEGORIES[item.category]?.label || 'Расход';
  return 'Операция';
}

function renderStats() {
  document.getElementById('statsEntered').textContent = formatMoney(state.totalEntered);
  document.getElementById('statsSaved').textContent = formatMoney(state.savings);
  document.getElementById('statsSpent').textContent = formatMoney(state.totalExpenses);
  document.getElementById('statsRemainder').textContent = formatMoney(getRemainder());

  const percent = getProgressPercent();
  document.getElementById('statsProgress').textContent = percent.toFixed(1).replace('.0', '') + '%';

  const catList = document.getElementById('categoryStatsList');
  const cats = Object.entries(state.categoryExpenses).filter(([, v]) => v > 0);

  if (cats.length === 0) {
    catList.innerHTML = '<p class="empty-state">Нет расходов</p>';
    return;
  }

  catList.innerHTML = cats
    .sort((a, b) => b[1] - a[1])
    .map(([key, value]) => {
      const cat = CATEGORIES[key];
      return `
        <div class="category-stat">
          <span class="category-stat__label">${cat.icon} ${cat.label}</span>
          <span class="category-stat__value">${formatMoney(value)}</span>
        </div>
      `;
    }).join('');
}

/* ===== История операций ===== */
function addHistoryEntry(type, amount, extra = {}) {
  const now = new Date();
  const entry = {
    id: Date.now(),
    type,
    amount,
    date: now.toISOString().split('T')[0],
    time: now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    ...extra
  };
  state.history.push(entry);
}

/* ===== Операции ===== */
function depositAmount(amount) {
  state.initialAmount += amount;
  state.totalEntered += amount;

  addHistoryEntry('deposit', amount);
  saveState();
  renderAll();
  showToast('Баланс обновлён: ' + formatMoney(getBalance()));
}

function saveMoney(amount) {
  if (amount > getBalance()) {
    showToast('Недостаточно средств на балансе');
    return false;
  }

  state.savings += amount;
  addHistoryEntry('save', amount);
  saveState();
  renderAll();
  showToast('Отложено ' + formatMoney(amount));
  return true;
}

function addExpense(amount, category) {
  if (amount > getBalance()) {
    showToast('Недостаточно средств на балансе');
    return false;
  }

  state.totalExpenses += amount;

  if (!state.categoryExpenses[category]) {
    state.categoryExpenses[category] = 0;
  }
  state.categoryExpenses[category] += amount;

  addHistoryEntry('expense', amount, { category });
  saveState();
  renderAll();
  showToast('Расход добавлен: ' + formatMoney(amount));
  return true;
}

/* ===== Модальные окна ===== */
function openModal(action) {
  currentModalAction = action;
  const overlay = document.getElementById('modalOverlay');
  const title = document.getElementById('modalTitle');
  const body = document.getElementById('modalBody');
  const submit = document.getElementById('modalSubmit');

  if (action === 'remainder') {
    title.textContent = '💳 Остаток';
    body.innerHTML = renderRemainderView();
    submit.style.display = 'none';
  } else {
    submit.style.display = 'block';

    if (action === 'deposit') {
      title.textContent = '💵 Ввести текущую сумму';
      body.innerHTML = `
        <div class="form-group">
          <label class="form-group__label">Сумма</label>
          <input type="number" class="form-input" id="modalInput" placeholder="0" inputmode="decimal" min="0" step="1">
        </div>
      `;
    } else if (action === 'save') {
      title.textContent = '🏦 Отложить деньги';
      body.innerHTML = `
        <div class="form-group">
          <label class="form-group__label">Сумма для откладывания</label>
          <input type="number" class="form-input" id="modalInput" placeholder="0" inputmode="decimal" min="0" step="1">
        </div>
        <p style="font-size:13px;color:var(--color-text-secondary);">Доступно: ${formatMoney(getBalance())}</p>
      `;
    } else if (action === 'expense') {
      title.textContent = '💸 Добавить расход';
      selectedCategory = 'food';
      body.innerHTML = `
        <div class="form-group">
          <label class="form-group__label">Сумма</label>
          <input type="number" class="form-input" id="modalInput" placeholder="0" inputmode="decimal" min="0" step="1">
        </div>
        <div class="form-group">
          <label class="form-group__label">Категория</label>
          <div class="category-grid" id="categoryGrid">
            ${Object.entries(CATEGORIES).map(([key, cat]) => `
              <button type="button" class="category-option ${key === 'food' ? 'category-option--selected' : ''}" data-category="${key}">
                ${cat.icon} ${cat.label}
              </button>
            `).join('')}
          </div>
        </div>
      `;

      body.querySelectorAll('.category-option').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedCategory = btn.dataset.category;
          body.querySelectorAll('.category-option').forEach(b =>
            b.classList.toggle('category-option--selected', b.dataset.category === selectedCategory)
          );
        });
      });
    }
  }

  overlay.classList.add('modal-overlay--visible');

  const input = document.getElementById('modalInput');
  if (input) {
    setTimeout(() => input.focus(), 300);
  }
}

function renderRemainderView() {
  const remainder = getRemainder();
  return `
    <div class="remainder-view">
      <div class="remainder-row">
        <span class="remainder-row__label">Первоначальная сумма</span>
        <span class="remainder-row__value">${formatMoney(state.initialAmount)}</span>
      </div>
      <div class="remainder-row">
        <span class="remainder-row__label">Отложено</span>
        <span class="remainder-row__value">${formatMoney(state.savings)}</span>
      </div>
      <div class="remainder-row">
        <span class="remainder-row__label">Потрачено</span>
        <span class="remainder-row__value">${formatMoney(state.totalExpenses)}</span>
      </div>
      <div class="remainder-row remainder-row--total">
        <span class="remainder-row__label">Осталось</span>
        <span class="remainder-row__value">${formatMoney(remainder)}</span>
      </div>
    </div>
  `;
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('modal-overlay--visible');
  currentModalAction = null;
}

function handleModalSubmit() {
  const input = document.getElementById('modalInput');
  if (!input) return;

  const amount = parseFloat(input.value);
  if (!amount || amount <= 0) {
    showToast('Введите корректную сумму');
    return;
  }

  let success = true;

  switch (currentModalAction) {
    case 'deposit':
      depositAmount(amount);
      break;
    case 'save':
      success = saveMoney(amount);
      break;
    case 'expense':
      success = addExpense(amount, selectedCategory);
      break;
  }

  if (success) closeModal();
}

/* ===== Toast ===== */
function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('toast--visible');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.remove('toast--visible'), 2500);
}
