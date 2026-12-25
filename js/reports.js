function setReportPeriod(p) {
  reportPeriod = p;
  document.querySelectorAll('.rep-period-btn').forEach(b => {
    b.className = 'rep-period-btn text-slate-600 dark:text-slate-300 px-3.5 py-1.5 rounded-lg transition';
  });
  document.getElementById('rep-period-' + p).className = 'rep-period-btn bg-cyan-600 text-white px-3.5 py-1.5 rounded-lg transition';
  document.getElementById('report-day-picker').classList.toggle('hidden', p !== 'day');
  document.getElementById('report-month-picker').classList.toggle('hidden', p !== 'month');
  document.getElementById('report-year-picker').classList.toggle('hidden', p !== 'year');
  const labels = { day: 'عرض التقرير اليومي', month: 'عرض التقرير الشهري', year: 'عرض التقرير السنوي' };
  document.getElementById('report-period-label').textContent = labels[p];
  renderReports();
}

function resetReportToToday() {
  const dEl = document.getElementById('report-day-picker');
  if (dEl) dEl.value = todayISO();
  reportTypeFilter = 'all';
  updateReportFilterButtons();
  setReportPeriod('day');
}

function setReportTypeFilter(f) {
  reportTypeFilter = f;
  updateReportFilterButtons();
  renderReports();
}

function updateReportFilterButtons() {
  document.querySelectorAll('.rep-type-btn').forEach(b => {
    b.className = 'rep-type-btn bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg font-semibold';
  });
  const active = document.getElementById('rep-type-' + reportTypeFilter);
  if (active) active.className = 'rep-type-btn bg-cyan-600 text-white px-2.5 py-1 rounded-lg font-semibold';
}

function matchesSelectedPeriod(isoDate) {
  const now = todayISO();
  const d = isoDate || now;
  const dayVal = document.getElementById('report-day-picker').value || now;
  const monthVal = document.getElementById('report-month-picker').value || now.slice(0, 7);
  const yearVal = document.getElementById('report-year-picker').value || now.slice(0, 4);
  if (reportPeriod === 'day') return d === dayVal;
  if (reportPeriod === 'month') return d.startsWith(monthVal);
  return d.startsWith(yearVal);
}

function populatePickers(dayId, monthId, yearId) {
  const now = todayISO();
  const [curYear, curMonth] = now.split('-');
  const dayEl = document.getElementById(dayId);
  const monthEl = document.getElementById(monthId);
  const yearEl = document.getElementById(yearId);
  if (!dayEl || !monthEl || !yearEl) return;

  if (!dayEl.value) dayEl.value = now;

  const years = new Set([curYear]);
  const months = new Set([`${curYear}-${curMonth}`]);

  const collectDate = (iso) => {
    if (!iso) return;
    const [y, m] = iso.split('-');
    if (y) years.add(y);
    if (y && m) months.add(`${y}-${m}`);
  };

  db.sales.forEach(s => collectDate(s.isoDate));
  (db.expenses || []).forEach(e => collectDate(e.isoDate));
  db.debtors.forEach(d => (d.history || []).forEach(h => collectDate(h.isoDate)));

  const prevMonth = monthEl.value || `${curYear}-${curMonth}`;
  const prevYear = yearEl.value || curYear;

  const sortedYears = Array.from(years).sort((a, b) => b.localeCompare(a));
  yearEl.innerHTML = sortedYears.map(y => `<option value="${y}">${y}</option>`).join('');
  yearEl.value = sortedYears.includes(prevYear) ? prevYear : curYear;

  const sortedMonths = Array.from(months).sort((a, b) => b.localeCompare(a));
  monthEl.innerHTML = sortedMonths.map(ym => {
    const [y, m] = ym.split('-');
    const label = `${monthNamesAr[Number(m) - 1] || m} ${y}`;
    return `<option value="${ym}">${label}</option>`;
  }).join('');
  monthEl.value = sortedMonths.includes(prevMonth) ? prevMonth : `${curYear}-${curMonth}`;
}

function initReportPickers() {
  populatePickers('report-day-picker', 'report-month-picker', 'report-year-picker');
}

function getFilteredSales() {
  return db.sales.filter(s => matchesSelectedPeriod(s.isoDate));
}

function getFilteredExpenses() {
  return (db.expenses || []).filter(e => matchesSelectedPeriod(e.isoDate));
}

function getFilteredDebtPayments(predicate = null) {
  const payments = [];
  db.debtors.forEach(d => {
    (d.history || []).forEach(h => {
      const ok = predicate ? predicate(h.isoDate) : matchesSelectedPeriod(h.isoDate);
      // استبعاد مرتجعات الدين (debt_return) حتى لا تُحسب كتحصيل نقدي
      if ((h.credit || 0) > 0 && h.payment !== 'debt_return' && ok) {
        payments.push({
          id: h.id || 0,
          debtorName: d.name,
          amount: h.credit,
          payment: h.payment === 'shamcash' ? 'shamcash' : 'cash',
          date: h.date,
          dateTime: h.dateTime || h.date,
          isoDate: h.isoDate
        });
      }
    });
  });
  return payments;
}

function renderStockValuationLists() {
  const items = db.products.filter(p => (p.qty || 0) > 0);
  const stockCostTotal = items.reduce((s, p) => s + (p.cost || 0) * (p.qty || 0), 0);
  const stockSaleTotal = items.reduce((s, p) => s + (p.price || 0) * (p.qty || 0), 0);
  const expectedStockProfit = items.reduce((s, p) => s + ((p.price || 0) - (p.cost || 0)) * (p.qty || 0), 0);

  document.getElementById('stock-valuation-summary').innerHTML = `
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-slate-700"><div class="text-xs text-slate-500">رأس المال (للبضاعة)</div><div class="text-xl font-extrabold mt-1">${fmt(stockCostTotal)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-cyan-600"><div class="text-xs text-slate-500">قيمة المبيع المتوقعة (للبضاعة)</div><div class="text-xl font-extrabold mt-1 text-cyan-600">${fmt(stockSaleTotal)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-emerald-600"><div class="text-xs text-slate-500">الأرباح المتوقعة من البضاعة</div><div class="text-xl font-extrabold mt-1 text-emerald-600">${fmt(expectedStockProfit)}</div></div>
  `;

  document.getElementById('capital-total-badge').textContent = fmt(stockCostTotal);
  document.getElementById('expected-profit-badge').textContent = `+${fmt(expectedStockProfit)}`;

  document.getElementById('capital-list-table').innerHTML = items.map(p => {
    const cap = (p.cost || 0) * (p.qty || 0);
    return `
      <tr class="border-b border-slate-100 dark:border-slate-800">
        <td class="p-2.5 font-bold">${escapeHtml(p.name)}</td>
        <td class="p-2.5">${p.qty}</td>
        <td class="p-2.5 text-slate-500">${fmt(p.cost)}</td>
        <td class="p-2.5 font-bold">${fmt(cap)}</td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="4" class="p-4 text-center text-slate-400">لا توجد بضاعة متوفرة في المخزون</td></tr>';

  document.getElementById('expected-profit-list-table').innerHTML = items.map(p => {
    const saleVal = (p.price || 0) * (p.qty || 0);
    const expProfit = ((p.price || 0) - (p.cost || 0)) * (p.qty || 0);
    return `
      <tr class="border-b border-slate-100 dark:border-slate-800">
        <td class="p-2.5 font-bold">${escapeHtml(p.name)}</td>
        <td class="p-2.5">${p.qty}</td>
        <td class="p-2.5 text-cyan-600 font-semibold">${fmt(saleVal)}</td>
        <td class="p-2.5 font-bold ${expProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${expProfit >= 0 ? '+' : ''}${fmt(expProfit)}</td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="4" class="p-4 text-center text-slate-400">لا توجد بضاعة متوفرة في المخزون</td></tr>';
}

function renderReports() {
  initReportPickers();
  const filtered = getFilteredSales();
  const filteredExp = getFilteredExpenses();
  const debtPayments = getFilteredDebtPayments();

  const debtCashIn = debtPayments.filter(p => p.payment !== 'shamcash').reduce((s, p) => s + p.amount, 0);
  const debtShamIn = debtPayments.filter(p => p.payment === 'shamcash').reduce((s, p) => s + p.amount, 0);
  const expTotal = filteredExp.reduce((s, e) => s + e.amount, 0);

  const cashIn = filtered.filter(s => s.payment === 'cash').reduce((s, x) => s + x.total, 0) + debtCashIn - expTotal;
  const shamIn = filtered.filter(s => s.payment === 'shamcash').reduce((s, x) => s + x.total, 0) + debtShamIn;
  const periodSalesTotal = filtered.reduce((s, x) => s + (x.category !== 'maintenance' ? x.total : 0), 0);
  const periodProfit = filtered.reduce((s, x) => s + x.profit, 0) - expTotal;
  const debtCollected = debtPayments.reduce((s, p) => s + p.amount, 0);
  const totalOutstandingDebts = db.debtors.reduce((s, d) => s + Math.max(0, d.balance), 0);

  document.getElementById('reports-summary').innerHTML = `
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-amber-500"><div class="text-xs text-slate-500">صندوق الكاش (بعد المصاريف)</div><div class="text-xl font-bold ${cashIn < 0 ? 'text-rose-600' : ''}">${fmt(cashIn)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-sky-500"><div class="text-xs text-slate-500">شام كاش (للفترة)</div><div class="text-xl font-bold text-cyan-600">${fmt(shamIn)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-cyan-600"><div class="text-xs text-slate-500">المبيعات والرصيد (للفترة)</div><div class="text-xl font-bold text-slate-800 dark:text-white">${fmt(periodSalesTotal)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-rose-600"><div class="text-xs text-slate-500">المصاريف (للفترة)</div><div class="text-xl font-bold text-rose-600">-${fmt(expTotal)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-emerald-600"><div class="text-xs text-slate-500">صافي الربح بعد المصاريف</div><div class="text-xl font-bold ${periodProfit < 0 ? 'text-rose-600' : 'text-emerald-600'}">${fmt(periodProfit)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-violet-600"><div class="text-xs text-slate-500">المقبوض من الديون</div><div class="text-xl font-bold text-violet-600">${fmt(debtCollected)}</div></div>
    <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-purple-600"><div class="text-xs text-slate-500">كم لك من الديون (الإجمالي)</div><div class="text-xl font-bold text-purple-600">${fmt(totalOutstandingDebts)}</div></div>
  `;

  renderStockValuationLists();
  document.getElementById('rep-recent-sales-list').innerHTML = renderRecentFeedHTML(filtered, filteredExp, { limit: 10, showDetails: true });

  const combinedRows = [
    ...filtered.map(s => ({
      sortKey: Number(s.id) || 0,
      type: s.category === 'mixed' ? 'sale' : s.category,
      html: `<tr class="border-b border-slate-100 dark:border-slate-800"><td class="p-2.5 whitespace-nowrap">${formatDateTimeDisplay(s)}</td><td class="p-2.5">${escapeHtml(s.desc)}</td><td class="p-2.5 font-bold">${fmt(s.total)}</td><td class="p-2.5 ${s.profit < 0 ? 'text-rose-600' : 'text-emerald-600'} font-bold">${s.profit >= 0 ? '+' : ''}${fmt(s.profit)}</td><td class="p-2.5">${s.payment === 'debt_return' ? 'مرتجع دين (' + escapeHtml(s.debtorName) + ')' : (s.payment === 'debt' ? 'دين (' + escapeHtml(s.debtorName) + ')' : (s.payment === 'shamcash' ? 'شام كاش' : 'نقدي'))}</td><td class="p-2.5"><button onclick="openSaleDetails(${s.id})" class="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition">تفاصيل</button></td></tr>`
    })),
    ...filteredExp.map(e => ({
      sortKey: Number(e.id) || 0,
      type: 'expense',
      html: `<tr class="border-b border-slate-100 dark:border-slate-800 bg-rose-50/40 dark:bg-rose-950/20"><td class="p-2.5 whitespace-nowrap">${formatDateTimeDisplay(e)}</td><td class="p-2.5">${e.type === 'home' ? 'مصاريف منزل' : 'مصاريف محل'}: ${escapeHtml(e.note)}</td><td class="p-2.5 font-bold text-rose-600">-${fmt(e.amount)}</td><td class="p-2.5 text-rose-600 font-bold">-${fmt(e.amount)}</td><td class="p-2.5">خصم من الكاش والربح</td><td class="p-2.5"><button onclick="openExpenseDetails(${e.id})" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition">تفاصيل</button></td></tr>`
    })),
    ...debtPayments.map((p, idx) => ({
      sortKey: Number(p.id) || Date.parse(p.isoDate || '') || idx,
      type: 'debt',
      html: `<tr class="border-b border-slate-100 dark:border-slate-800 bg-violet-50/40 dark:bg-violet-950/20"><td class="p-2.5 whitespace-nowrap">${formatDateTimeDisplay(p)}</td><td class="p-2.5">سند قبض من المدين: ${escapeHtml(p.debtorName)}</td><td class="p-2.5 font-bold text-violet-600">${fmt(p.amount)}</td><td class="p-2.5 text-slate-400">-</td><td class="p-2.5">تحصيل دين — ${p.payment === 'shamcash' ? 'شام كاش' : 'نقدي'}</td><td class="p-2.5"><button onclick="openDebtPaymentDetails(${p.id}, '${escapeHtml(p.debtorName).replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition">تفاصيل</button></td></tr>`
    }))
  ]
  .filter(r => reportTypeFilter === 'all' ? true : r.type === reportTypeFilter)
  .sort((a, b) => b.sortKey - a.sortKey);

  document.getElementById('reports-table').innerHTML = combinedRows.map(r => r.html).join('') || '<tr><td colspan="6" class="p-4 text-center text-slate-400">لا توجد عمليات مطابقة في هذه الفترة</td></tr>';
}

function openTxDetailsModal(title, subtitle, htmlBody) {
  document.getElementById('tx-details-title').textContent = title;
  document.getElementById('tx-details-subtitle').textContent = subtitle;
  document.getElementById('tx-details-body').innerHTML = htmlBody;
  document.getElementById('tx-details-modal').classList.remove('hidden');
}

function closeTxDetailsModal() {
  document.getElementById('tx-details-modal').classList.add('hidden');
}

function getSaleItemsWithReturned(sale) {
  const baseItems = Array.isArray(sale.items) && sale.items.length
    ? sale.items
    : [{ kind: sale.category === 'credit' ? 'credit' : (sale.category === 'maintenance' ? 'maintenance' : 'product'), name: sale.desc, qty: 1, cost: (sale.total - sale.profit), price: sale.total, lineTotal: sale.total, lineProfit: sale.profit }];

  const relatedReturns = db.sales.filter(x => x.category === 'return' && Number(x.refSaleId) === Number(sale.id));
  const returnedByKey = {};
  relatedReturns.forEach(ret => {
    (ret.items || []).forEach(it => {
      const key = it.id ? `id:${it.id}` : `name:${it.name}`;
      returnedByKey[key] = (returnedByKey[key] || 0) + (Number(it.qty) || 0);
    });
  });

  return baseItems.map((it, idx) => {
    const key = it.id ? `id:${it.id}` : `name:${it.name}`;
    const origQty = Math.max(0, Number(it.qty) || 0);
    const alreadyReturned = Math.min(origQty, returnedByKey[key] || 0);
    const remainingQty = Math.max(0, origQty - alreadyReturned);
    const unitPrice = Number(it.price) || 0;
    const unitCost = Number(it.cost) || 0;
    const unitProfit = unitPrice - unitCost;
    return {
      ...it,
      _idx: idx,
      origQty,
      alreadyReturned,
      remainingQty,
      unitPrice,
      unitCost,
      unitProfit,
      origLineTotal: it.lineTotal ?? (unitPrice * origQty),
      origLineProfit: it.lineProfit ?? (unitProfit * origQty),
      remLineTotal: unitPrice * remainingQty,
      remLineProfit: unitProfit * remainingQty
    };
  });
}

function openSaleDetails(id) {
  const s = db.sales.find(x => Number(x.id) === Number(id));
  if (!s) return;
  const catMap = { sale: 'فاتورة بيع', credit: 'تحويل رصيد', maintenance: 'صيانة', mixed: 'فاتورة متنوعة', return: 'سند مرتجع' };
  const payMap = { cash: 'كاش (نقدي)', shamcash: 'شام كاش', debt: `دين / آجل (${s.debtorName || '-'})`, debt_return: `مرتجع دين (${s.debtorName || '-'})` };

  const enriched = getSaleItemsWithReturned(s);
  const hasAnyReturns = s.category !== 'return' && enriched.some(it => it.alreadyReturned > 0);
  const remTotal = enriched.reduce((sum, it) => sum + it.remLineTotal, 0);
  const remProfit = enriched.reduce((sum, it) => sum + it.remLineProfit, 0);

  const origRowsHtml = enriched.map(it => `
    <tr class="border-b border-slate-100 dark:border-slate-800">
      <td class="p-2 font-semibold">${escapeHtml(it.name)}</td>
      <td class="p-2">${it.origQty}</td>
      <td class="p-2">${fmt(it.unitPrice)}</td>
      <td class="p-2 font-bold">${fmt(it.origLineTotal)}</td>
      <td class="p-2 text-emerald-600 font-bold">+${fmt(it.origLineProfit)}</td>
    </tr>
  `).join('');

  const modifiedCopyHtml = hasAnyReturns ? `
    <div class="mt-4 border-2 border-amber-400/70 bg-amber-50/50 dark:bg-amber-950/20 rounded-2xl p-3 space-y-2.5">
      <div class="flex items-center justify-between">
        <h4 class="font-extrabold text-sm text-amber-800 dark:text-amber-300">📋 النسخة المعدّلة بعد الإرجاع</h4>
        <span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900 text-amber-900 dark:text-amber-200">محدّثة</span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-xs text-right border-collapse">
          <thead>
            <tr class="bg-amber-100/80 dark:bg-amber-900/40">
              <th class="p-2 rounded-r-lg">الصنف / البند</th>
              <th class="p-2">المتبقي</th>
              <th class="p-2">المُرجع</th>
              <th class="p-2">الإجمالي الجديد</th>
              <th class="p-2 rounded-l-lg">الربح الجديد</th>
            </tr>
          </thead>
          <tbody>
            ${enriched.map(it => `
              <tr class="border-b border-amber-200/60 dark:border-amber-900/40 ${it.remainingQty === 0 ? 'opacity-50 line-through' : ''}">
                <td class="p-2 font-semibold">${escapeHtml(it.name)}</td>
                <td class="p-2 font-bold">${it.remainingQty}</td>
                <td class="p-2 text-rose-600 font-bold">${it.alreadyReturned > 0 ? '-' + it.alreadyReturned : '0'}</td>
                <td class="p-2 font-bold">${fmt(it.remLineTotal)}</td>
                <td class="p-2 text-emerald-600 font-bold">+${fmt(it.remLineProfit)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="flex justify-between items-center bg-white/80 dark:bg-slate-900/60 p-2.5 rounded-xl text-xs font-extrabold">
        <span>الإجمالي بعد التعديل: <span class="text-cyan-700 dark:text-cyan-300">${fmt(remTotal)}</span></span>
        <span class="text-emerald-600 dark:text-emerald-400">الربح بعد التعديل: +${fmt(remProfit)}</span>
      </div>
    </div>
  ` : '';

  const body = `
    <div class="grid grid-cols-2 gap-2.5 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl text-xs">
      <div><span class="text-slate-500">رقم الفاتورة:</span> <strong class="font-mono">#${s.id}</strong></div>
      <div><span class="text-slate-500">التاريخ والوقت:</span> <strong>${formatDateTimeDisplay(s)}</strong></div>
      <div><span class="text-slate-500">النوع:</span> <strong>${catMap[s.category] || escapeHtml(s.category)}</strong></div>
      <div><span class="text-slate-500">طريقة الدفع:</span> <strong>${escapeHtml(payMap[s.payment] || s.payment)}</strong></div>
      <div class="col-span-2"><span class="text-slate-500">ملاحظة:</span> <strong>${escapeHtml(s.note || 'لا توجد')}</strong></div>
    </div>
    <div class="text-xs font-bold text-slate-600 dark:text-slate-300 pt-1">النسخة الأصلية للفاتورة:</div>
    <div class="overflow-x-auto">
      <table class="w-full text-xs text-right border-collapse">
        <thead>
          <tr class="bg-slate-100 dark:bg-slate-800">
            <th class="p-2 rounded-r-lg">الصنف / البند</th>
            <th class="p-2">الكمية</th>
            <th class="p-2">السعر</th>
            <th class="p-2">الإجمالي</th>
            <th class="p-2 rounded-l-lg">الربح</th>
          </tr>
        </thead>
        <tbody>${origRowsHtml}</tbody>
      </table>
    </div>
    <div class="flex justify-between items-center bg-cyan-50 dark:bg-cyan-950/40 p-3 rounded-xl font-extrabold">
      <span>الإجمالي الأصلي: <span class="text-cyan-700 dark:text-cyan-300">${fmt(s.total)}</span></span>
      <span class="text-emerald-600 dark:text-emerald-400">صافي الربح: +${fmt(s.profit)}</span>
    </div>
    ${modifiedCopyHtml}
  `;

  const canReturn = s.category !== 'return' && enriched.some(it => it.remainingQty > 0);
  const returnActions = s.category !== 'return' ? `
    <div class="flex flex-wrap gap-2 pt-2 no-print">
      ${canReturn ? `<button onclick="openReturnEditor(${s.id})" class="flex-1 bg-amber-600 hover:bg-amber-700 text-white py-2 rounded-xl font-bold text-xs transition">✂️ إرجاع / تعديل الأصناف</button>` : ''}
      ${canReturn ? `<button onclick="returnSaleInvoice(${s.id}, false)" class="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2 rounded-xl font-bold text-xs transition">↩️ إرجاع المتبقي بالكامل</button>` : ''}
      <button onclick="closeTxDetailsModal(); openInvoicePrintModal(db.sales.find(x => Number(x.id) === Number(${s.id})))" class="px-3 py-2 rounded-xl bg-slate-800 text-white font-bold text-xs transition">🖨️ طباعة الفاتورة</button>
    </div>
  ` : '';
  openTxDetailsModal('🧾 تفاصيل الفاتورة الكاملة', `مرجع #${s.id}`, body + returnActions);
}

function openReturnEditor(saleId) {
  const s = db.sales.find(x => Number(x.id) === Number(saleId));
  if (!s || s.category === 'return') return;
  const enriched = getSaleItemsWithReturned(s).filter(it => it.remainingQty > 0);
  if (!enriched.length) return alert('تم إرجاع جميع أصناف هذه الفاتورة مسبقاً');

  const rowsHtml = enriched.map(it => `
    <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700" data-ret-row="${it._idx}">
      <div class="min-w-[140px]">
        <div class="font-bold text-xs">${escapeHtml(it.name)}</div>
        <div class="text-[11px] text-slate-500">المتبقي: ${it.remainingQty} • السعر: ${fmt(it.unitPrice)}</div>
      </div>
      <div class="flex items-center gap-1.5">
        <button type="button" onclick="stepReturnQty(${it._idx}, -1, ${it.remainingQty})" class="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 font-bold text-sm hover:bg-slate-300">−</button>
        <input id="ret-qty-${it._idx}" type="number" min="0" max="${it.remainingQty}" value="0" class="w-12 text-center border border-slate-300 dark:border-slate-600 rounded-lg py-1 text-xs font-bold bg-white dark:bg-slate-900" />
        <button type="button" onclick="stepReturnQty(${it._idx}, 1, ${it.remainingQty})" class="w-7 h-7 rounded-lg bg-slate-200 dark:bg-slate-700 font-bold text-sm hover:bg-slate-300">+</button>
        <button type="button" onclick="setReturnMax(${it._idx}, ${it.remainingQty})" class="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition">🗑️ حذف الصنف</button>
      </div>
    </div>
  `).join('');

  const body = `
    <p class="text-xs text-slate-500">حدد كمية الإرجاع لكل صنف (أو اضغط «حذف الصنف» لإرجاع كامل كميته). سيتم تحديث المخزون، الصندوق، التقارير، وعرض نسخة معدّلة داخل التفاصيل.</p>
    <div class="space-y-2 max-h-72 overflow-y-auto">${rowsHtml}</div>
    <div class="flex gap-2 pt-2">
      <button onclick="submitInteractiveReturn(${s.id})" class="flex-1 bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-bold text-xs transition">✅ تأكيد الإرجاع وتحديث العدادات</button>
      <button onclick="openSaleDetails(${s.id})" class="px-4 bg-slate-200 dark:bg-slate-800 rounded-xl font-bold text-xs transition">رجوع</button>
    </div>
  `;
  openTxDetailsModal('✂️ إرجاع / تعديل أصناف الفاتورة', `مرجع #${s.id}`, body);
}

function stepReturnQty(idx, delta, maxQty) {
  const el = document.getElementById('ret-qty-' + idx);
  if (!el) return;
  const cur = parseInt(el.value, 10) || 0;
  el.value = Math.max(0, Math.min(maxQty, cur + delta));
}

function setReturnMax(idx, maxQty) {
  const el = document.getElementById('ret-qty-' + idx);
  if (el) el.value = maxQty;
}

function submitInteractiveReturn(saleId) {
  const sale = db.sales.find(x => Number(x.id) === Number(saleId));
  if (!sale || sale.category === 'return') return;
  const enriched = getSaleItemsWithReturned(sale);
  const returnedItems = [];

  enriched.forEach(it => {
    const el = document.getElementById('ret-qty-' + it._idx);
    if (!el) return;
    const q = Math.max(0, Math.min(it.remainingQty, parseInt(el.value, 10) || 0));
    if (q > 0) {
      returnedItems.push({
        id: it.id,
        kind: it.kind || 'product',
        name: it.name,
        qty: q,
        cost: it.unitCost,
        price: it.unitPrice,
        lineTotal: it.unitPrice * q,
        lineProfit: it.unitProfit * q
      });
    }
  });

  if (!returnedItems.length) return alert('حدد كمية واحدة على الأقل للإرجاع أو اضغط حذف الصنف');
  const hasNonProduct = returnedItems.some(it => it.kind === 'credit' || it.kind === 'maintenance');
  if (hasNonProduct && !confirm('تنبيه: المرتجع يتضمن تحويل رصيد أو صيانة — سيتم خصم القيمة من الصندوق/المدين والأرباح مباشرة دون تعديل المخزون. متابعة؟')) {
    return;
  }
  applyReturnTransaction(sale, returnedItems, 'تم تنفيذ الإرجاع وتحديث المخزون والعدادات');
}

function returnSaleInvoice(saleId, isPartial = false) {
  const sale = db.sales.find(x => Number(x.id) === Number(saleId));
  if (!sale || sale.category === 'return') return;
  if (isPartial) {
    openReturnEditor(saleId);
    return;
  }
  const remaining = getSaleItemsWithReturned(sale).filter(it => it.remainingQty > 0);
  if (!remaining.length) return alert('تم إرجاع هذه الفاتورة بالكامل مسبقاً');
  const hasNonProduct = remaining.some(it => it.kind === 'credit' || it.kind === 'maintenance');
  const msg = hasNonProduct
    ? 'تنبيه: هذه الفاتورة تتضمن تحويل رصيد أو صيانة. سيتم خصمها من الصندوق/حساب المدين والأرباح. تأكيد الإرجاع بالكامل؟'
    : 'تأكيد إرجاع المتبقي من الفاتورة بالكامل وتحديث المخزون والمدينين والصندوق؟';
  if (!confirm(msg)) return;

  const returnedItems = remaining.map(it => ({
    id: it.id,
    kind: it.kind || 'product',
    name: it.name,
    qty: it.remainingQty,
    cost: it.unitCost,
    price: it.unitPrice,
    lineTotal: it.unitPrice * it.remainingQty,
    lineProfit: it.unitProfit * it.remainingQty
  }));
  applyReturnTransaction(sale, returnedItems, 'تم إرجاع الفاتورة بالكامل وتحديث العدادات');
}

function applyReturnTransaction(sale, returnedItems, toastMsg) {
  const returnTotal = returnedItems.reduce((s, it) => s + (Number(it.lineTotal) || 0), 0);
  const returnProfit = returnedItems.reduce((s, it) => s + (Number(it.lineProfit) || 0), 0);

  returnedItems.forEach(it => {
    if (it.kind === 'product') {
      let prod = null;
      if (it.id) {
        prod = db.products.find(p => Number(p.id) === Number(it.id));
      }
      if (!prod && it.name) {
        prod = db.products.find(p => it.name.startsWith(p.name));
      }
      if (prod) {
        prod.qty = (Number(prod.qty) || 0) + (Number(it.qty) || 0);
      }
    }
  });

  if (sale.payment === 'debt' && sale.debtorName) {
    const debtor = db.debtors.find(d => d.name === sale.debtorName);
    if (debtor) {
      debtor.balance = (Number(debtor.balance) || 0) - returnTotal;
      debtor.history.push({
        id: Date.now(),
        isoDate: todayISO(),
        date: new Date().toLocaleDateString('ar-SY'),
        dateTime: nowDateTimeAr(),
        desc: `مرتجع فاتورة #${sale.id}`,
        debit: 0,
        credit: returnTotal,
        payment: 'debt_return',
        balance: debtor.balance
      });
    }
  }

  const dt = nowDateTimeAr();
  const itemsText = returnedItems.map(i => `${i.name} ×${i.qty}`).join('، ');
  db.sales.unshift({
    id: Date.now(),
    isoDate: todayISO(),
    date: new Date().toLocaleDateString('ar-SY'),
    dateTime: dt,
    category: 'return',
    refSaleId: sale.id,
    desc: `مرتجع فاتورة #${sale.id} — ${itemsText}`,
    items: returnedItems,
    total: -Math.abs(returnTotal),
    profit: -Math.abs(returnProfit),
    payment: sale.payment === 'debt' ? 'debt_return' : sale.payment,
    debtorName: sale.debtorName || ''
  });

  saveDB(toastMsg);
  openSaleDetails(sale.id);
}

function openExpenseDetails(id) {
  const e = (db.expenses || []).find(x => Number(x.id) === Number(id));
  if (!e) return;
  const body = `
    <div class="space-y-2 bg-rose-50 dark:bg-rose-950/30 p-4 rounded-xl text-sm">
      <div><span class="text-slate-500">النوع:</span> <strong>${e.type === 'home' ? 'مصاريف منزل' : 'مصاريف محل'}</strong></div>
      <div><span class="text-slate-500">البيان:</span> <strong>${escapeHtml(e.note)}</strong></div>
      <div><span class="text-slate-500">التاريخ والوقت:</span> <strong>${formatDateTimeDisplay(e)}</strong></div>
      <div><span class="text-slate-500">المبلغ المخصوم:</span> <strong class="text-rose-600">-${fmt(e.amount)}</strong></div>
    </div>
  `;
  openTxDetailsModal('💸 تفاصيل المصروف', `مرجع #${e.id}`, body);
}

function openDebtPaymentDetails(id, debtorName) {
  let found = null;
  for (const d of db.debtors) {
    const h = (d.history || []).find(x => Number(x.id) === Number(id));
    if (h) { found = { h, name: d.name, phone: d.phone }; break; }
  }
  const h = found ? found.h : null;
  const body = `
    <div class="space-y-2 bg-violet-50 dark:bg-violet-950/30 p-4 rounded-xl text-sm">
      <div><span class="text-slate-500">المدين:</span> <strong>${escapeHtml(found ? found.name : debtorName)}</strong></div>
      <div><span class="text-slate-500">الهاتف:</span> <strong>${escapeHtml(found?.phone || '-')}</strong></div>
      <div><span class="text-slate-500">التاريخ والوقت:</span> <strong>${h ? formatDateTimeDisplay(h) : '-'}</strong></div>
      <div><span class="text-slate-500">البيان:</span> <strong>${escapeHtml(h?.desc || 'سند قبض')}</strong></div>
      <div><span class="text-slate-500">المبلغ المقبوض:</span> <strong class="text-violet-600">${fmt(h?.credit || 0)}</strong></div>
      <div><span class="text-slate-500">الرصيد المتبقي بعد الدفعة:</span> <strong>${fmt(h?.balance ?? 0)}</strong></div>
    </div>
  `;
  openTxDetailsModal('💵 تفاصيل سند القبض', `مرجع #${id}`, body);
}
