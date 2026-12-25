const STORAGE_KEY = 'itunes_mobile_accounting_v12';
const THEME_KEY = 'itunes_mobile_theme';

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function nowDateTimeAr() {
  const now = new Date();
  const dateStr = now.toLocaleDateString('ar-SY');
  const timeStr = now.toLocaleTimeString('ar-SY', { hour: '2-digit', minute: '2-digit' });
  return `${dateStr} — ${timeStr}`;
}

function formatDateTimeDisplay(item) {
  if (!item) return '-';
  return item.dateTime || item.date || '-';
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// حساب تحويل الرصيد: إدخال المبلغ الأساسي + زيادة 20%
function calcCreditFromBase(baseAmount) {
  const base = Math.max(0, parseFloat(baseAmount) || 0);
  const profit = Math.round(base * 0.20);
  const total = base + profit;
  return { base, profit, total };
}

const defaultData = {
  products: [],
  sales: [],
  expenses: [],
  debtors: [],
  cart: []
};

let loaded = null;
try {
  loaded = JSON.parse(localStorage.getItem(STORAGE_KEY));
} catch {
  loaded = null;
}

let db = loaded ? { ...defaultData, ...loaded, expenses: loaded.expenses || [] } : defaultData;
let posFilter = 'all';
let invFilter = 'all';
let expFilter = 'all';
let expPeriod = 'day';
let maintPeriod = 'day';
let reportPeriod = 'day';
let reportTypeFilter = 'all';
let dashScope = 'today';
let autoScanEnabled = true;

let scanBuffer = '';
let scanLastTime = 0;

const monthNamesAr = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
];

const arToEnMap = {
  'ض': 'q', 'ص': 'w', 'ث': 'e', 'ق': 'r', 'ف': 't', 'غ': 'y', 'ع': 'u', 'ه': 'i', 'خ': 'o', 'ح': 'p',
  'ش': 'a', 'س': 's', 'ي': 'd', 'ب': 'f', 'ل': 'g', 'ا': 'h', 'ت': 'j', 'ن': 'k', 'م': 'l',
  'ئ': 'z', 'ء': 'x', 'ؤ': 'c', 'ر': 'v', 'ى': 'b', 'ة': 'n', 'و': 'm'
};

function normalizeCode(raw) {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  return cleaned
    .split('')
    .map(ch => arToEnMap[ch] || ch)
    .join('')
    .toLowerCase();
}

function playBeep(ok = true) {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ok ? 'sine' : 'triangle';
    osc.frequency.value = ok ? 920 : 320;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => { osc.stop(); ctx.close(); }, ok ? 110 : 220);
  } catch {}
}

function bindQuickAddEnter(inputIds, callback) {
  inputIds.forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        callback();
      }
    });
  });
}

function handleLogoLoad(img) {
  img.classList.remove('hidden');
  document.getElementById('default-logo-svg').classList.add('hidden');
}

function handleLogoError(img) {
  const fallbacks = JSON.parse(img.dataset.fallbacks || '[]');
  const idx = Number(img.dataset.fallbackIdx || 0);
  if (idx < fallbacks.length) {
    img.dataset.fallbackIdx = String(idx + 1);
    img.src = fallbacks[idx];
  } else {
    img.classList.add('hidden');
    document.getElementById('default-logo-svg').classList.remove('hidden');
  }
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'dark') {
    document.documentElement.classList.add('dark');
    document.getElementById('theme-icon').textContent = '☀️';
  }
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle('dark');
  localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
  document.getElementById('theme-icon').textContent = isDark ? '☀️' : '🌙';
}

function showToast(msg) {
  const t = document.getElementById('toast');
  document.getElementById('toast-text').textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => t.classList.add('hidden'), 2200);
}

function saveDB(msg) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  renderAll();
  if (msg) showToast(msg);
}

function fmt(n) { return Number(n || 0).toLocaleString('en-US'); }

function switchTab(name) {
  document.querySelectorAll('main > section').forEach(s => s.classList.add('hidden'));
  const sec = document.getElementById('tab-' + name);
  sec.classList.remove('hidden');
  sec.classList.remove('panel-enter');
  void sec.offsetWidth;
  sec.classList.add('panel-enter');
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('tab-active'));
  document.getElementById('nav-' + name).classList.add('tab-active');
  renderAll();
  if (name === 'pos') setTimeout(() => document.getElementById('pos-barcode-input')?.focus(), 80);
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `itunes-mobile-backup-${todayISO()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('تم تصدير النسخة الاحتياطية');
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const parsed = JSON.parse(e.target.result);
      db = { ...defaultData, ...parsed, expenses: parsed.expenses || [] };
      saveDB('تمت استعادة النسخة الاحتياطية');
    } catch {
      alert('ملف النسخة الاحتياطية غير صالح');
    }
  };
  reader.readAsText(file);
}

function renderAll() {
  const today = todayISO();
  const isToday = dashScope === 'today';
  const scopedSales = isToday ? db.sales.filter(x => (x.isoDate || today) === today) : db.sales;
  const scopedExpenses = isToday ? (db.expenses || []).filter(e => (e.isoDate || today) === today) : (db.expenses || []);
  const totalDebts = db.debtors.reduce((s, d) => s + Math.max(0, d.balance), 0);

  const debtTotalEl = document.getElementById('debtors-total-counter');
  const debtCountEl = document.getElementById('debtors-count-counter');
  if (debtTotalEl) debtTotalEl.textContent = fmt(totalDebts);
  if (debtCountEl) debtCountEl.textContent = fmt(db.debtors.length);

  document.getElementById('dash-low-stock-list').innerHTML = renderLowStockHTML();
  document.getElementById('dash-recent-sales-list').innerHTML = renderRecentFeedHTML(scopedSales, scopedExpenses);

  renderInventoryTable();
  renderExpenses();
  renderMaintenance();

  document.getElementById('credit-table').innerHTML = db.sales.filter(s => s.category === 'credit').map(s => `
    <tr class="border-b border-slate-100 dark:border-slate-800">
      <td class="p-2.5 whitespace-nowrap">${formatDateTimeDisplay(s)}</td>
      <td class="p-2.5">${escapeHtml(s.desc)}</td>
      <td class="p-2.5 font-bold">${fmt(s.total)}</td>
      <td class="p-2.5 text-emerald-600 font-bold">${fmt(s.profit)}</td>
      <td class="p-2.5">${s.payment === 'shamcash' ? 'شام كاش' : (s.payment === 'debt' ? 'دين' : 'كاش')}</td>
      <td class="p-2.5"><button onclick="openSaleDetails(${s.id})" class="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition">تفاصيل</button></td>
    </tr>
  `).join('') || '<tr><td colspan="6" class="p-4 text-center text-slate-400">لا توجد تحويلات رصيد</td></tr>';

  renderPosDebtorSelect();
  renderDebtorsList();
  renderReports();
  renderPosItems();
  renderCart();
}
