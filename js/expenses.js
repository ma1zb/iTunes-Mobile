function setExpPeriod(p) {
  expPeriod = p;
  document.querySelectorAll('.exp-period-btn').forEach(b => {
    b.className = 'exp-period-btn text-slate-600 dark:text-slate-300 px-3.5 py-1.5 rounded-lg transition';
  });
  document.getElementById('exp-period-' + p).className = 'exp-period-btn bg-rose-600 text-white px-3.5 py-1.5 rounded-lg transition';
  document.getElementById('exp-day-picker').classList.toggle('hidden', p !== 'day');
  document.getElementById('exp-month-picker').classList.toggle('hidden', p !== 'month');
  document.getElementById('exp-year-picker').classList.toggle('hidden', p !== 'year');
  const labels = { day: 'عرض المصاريف اليومية', month: 'عرض المصاريف الشهرية', year: 'عرض المصاريف السنوية' };
  document.getElementById('exp-period-label').textContent = labels[p];
  renderExpenses();
}

function resetExpToToday() {
  const dEl = document.getElementById('exp-day-picker');
  if (dEl) dEl.value = todayISO();
  setExpPeriod('day');
}

function setExpFilter(f) {
  expFilter = f;
  document.querySelectorAll('.exp-filter-btn').forEach(b => {
    b.className = 'exp-filter-btn bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-lg font-semibold';
  });
  document.getElementById('exp-filter-' + f).className = 'exp-filter-btn bg-rose-600 text-white px-3 py-1 rounded-lg font-semibold';
  renderExpenses();
}

function matchesExpPeriod(isoDate) {
  const now = todayISO();
  const d = isoDate || now;
  const dayVal = document.getElementById('exp-day-picker').value || now;
  const monthVal = document.getElementById('exp-month-picker').value || now.slice(0, 7);
  const yearVal = document.getElementById('exp-year-picker').value || now.slice(0, 4);
  if (expPeriod === 'day') return d === dayVal;
  if (expPeriod === 'month') return d.startsWith(monthVal);
  return d.startsWith(yearVal);
}

function initExpPickers() {
  populatePickers('exp-day-picker', 'exp-month-picker', 'exp-year-picker');
}

function recordExpense() {
  const type = document.getElementById('exp-type').value;
  const note = document.getElementById('exp-note').value.trim();
  const amount = parseFloat(document.getElementById('exp-amount').value) || 0;
  if (amount <= 0) return alert('أدخل مبلغ المصروف');
  db.expenses.unshift({
    id: Date.now(),
    isoDate: todayISO(),
    date: new Date().toLocaleDateString('ar-SY'),
    dateTime: nowDateTimeAr(),
    type,
    note: note || (type === 'home' ? 'مصروف منزل' : 'مصروف محل'),
    amount
  });
  document.getElementById('exp-note').value = '';
  document.getElementById('exp-amount').value = '';
  saveDB('تم خصم المصروف من الربح وصندوق الكاش');
}

function deleteExpense(id) {
  if (!confirm('حذف هذا المصروف وإرجاعه للربح وصندوق الكاش؟')) return;
  db.expenses = (db.expenses || []).filter(e => e.id !== id);
  saveDB('تم حذف المصروف');
}

function renderExpenses() {
  initExpPickers();
  const periodList = (db.expenses || []).filter(e => matchesExpPeriod(e.isoDate));
  const homeTotal = periodList.filter(e => e.type === 'home').reduce((s, e) => s + e.amount, 0);
  const shopTotal = periodList.filter(e => e.type === 'shop').reduce((s, e) => s + e.amount, 0);
  const totalExp = homeTotal + shopTotal;

  document.getElementById('expenses-summary').innerHTML = `
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-rose-600"><div class="text-xs text-slate-500">إجمالي المصاريف (للفترة)</div><div class="text-xl font-extrabold mt-1 text-rose-600">${fmt(totalExp)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-pink-500"><div class="text-xs text-slate-500">مصاريف منزل (للفترة)</div><div class="text-xl font-extrabold mt-1">${fmt(homeTotal)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-amber-500"><div class="text-xs text-slate-500">مصاريف محل (للفترة)</div><div class="text-xl font-extrabold mt-1">${fmt(shopTotal)}</div></div>
  `;

  const list = periodList.filter(e => expFilter === 'all' ? true : e.type === expFilter);
  document.getElementById('expenses-table').innerHTML = list.map(e => `
    <tr class="border-b border-slate-100 dark:border-slate-800">
      <td class="p-2.5">${formatDateTimeDisplay(e)}</td>
      <td class="p-2.5"><span class="px-2 py-0.5 rounded-md text-xs font-bold ${e.type === 'home' ? 'bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}">${e.type === 'home' ? 'مصاريف منزل' : 'مصاريف محل'}</span></td>
      <td class="p-2.5 font-semibold">${escapeHtml(e.note)}</td>
      <td class="p-2.5 text-rose-600 font-bold">-${fmt(e.amount)}</td>
      <td class="p-2.5"><button onclick="deleteExpense(${e.id})" class="text-rose-500 font-bold hover:underline">حذف</button></td>
    </tr>
  `).join('') || '<tr><td colspan="5" class="p-4 text-center text-slate-400">لا توجد مصاريف مسجلة في هذه الفترة</td></tr>';
}
