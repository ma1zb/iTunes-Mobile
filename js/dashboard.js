function setDashScope(scope) {
  dashScope = scope;
  document.querySelectorAll('.dash-scope-btn').forEach(b => {
    b.className = 'dash-scope-btn text-slate-600 dark:text-slate-300 px-3.5 py-1.5 rounded-lg transition';
  });
  document.getElementById('dash-scope-' + scope).className = 'dash-scope-btn bg-cyan-600 text-white px-3.5 py-1.5 rounded-lg transition';
  document.getElementById('dash-scope-label').textContent = scope === 'today'
    ? `تحديث يومي تلقائي — يعرض عمليات اليوم (${todayISO()})`
    : 'يعرض الإجمالي التراكمي لجميع الفترات';
  document.getElementById('dash-recent-title').textContent = scope === 'today'
    ? '🕒 آخر العمليات والمصاريف (اليوم)'
    : '🕒 آخر العمليات والمصاريف (الكل)';
  renderAll();
}

function scheduleMidnightRefresh() {
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
  const ms = Math.max(1000, nextMidnight - now);
  setTimeout(() => {
    const curISO = todayISO();
    ['report-day-picker', 'exp-day-picker', 'maint-day-picker'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = curISO;
    });
    renderAll();
    showToast(`بدأ يوم جديد (${curISO}) — تم تحديث الإحصائيات`);
    scheduleMidnightRefresh();
  }, ms);
}

function renderLowStockHTML() {
  const low = db.products.filter(p => p.qty <= p.min);
  return low.map(p => `<div class="flex justify-between p-2.5 bg-rose-50 dark:bg-rose-950/40 rounded-xl text-rose-700 dark:text-rose-300"><span>${escapeHtml(p.name)}</span><span class="font-bold">المتبقي: ${p.qty}</span></div>`).join('') || '<p class="text-slate-400">لا توجد نواقص حالياً</p>';
}

function renderRecentFeedHTML(salesList, expensesList, opts = {}) {
  const limit = opts.limit ?? 5;
  const showDetails = opts.showDetails ?? false;
  const feed = [
    ...salesList.map(s => ({
      sortKey: Number(s.id) || 0,
      html: `<div class="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl">
        <span class="truncate max-w-full sm:max-w-[60%]">${escapeHtml(s.desc)}</span>
        <div class="flex items-center gap-2 shrink-0">
          <span class="font-bold ${s.profit < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}">${s.profit >= 0 ? '+' : ''}${fmt(s.profit)} ربح</span>
          ${showDetails ? `<button onclick="openSaleDetails(${s.id})" class="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition">تفاصيل</button>` : ''}
        </div>
      </div>`
    })),
    ...expensesList.map(e => ({
      sortKey: Number(e.id) || 0,
      html: `<div class="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-rose-50/70 dark:bg-rose-950/30 rounded-xl">
        <span class="truncate max-w-full sm:max-w-[60%]">مصروف (${e.type === 'home' ? 'منزل' : 'محل'}): ${escapeHtml(e.note)}</span>
        <div class="flex items-center gap-2 shrink-0">
          <span class="font-bold text-rose-600 dark:text-rose-400">-${fmt(e.amount)}</span>
          ${showDetails ? `<button onclick="openExpenseDetails(${e.id})" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition">تفاصيل</button>` : ''}
        </div>
      </div>`
    }))
  ].sort((a, b) => b.sortKey - a.sortKey);

  const sliced = limit ? feed.slice(0, limit) : feed;
  return sliced.map(x => x.html).join('') || '<p class="text-slate-400">لا توجد عمليات مسجلة في هذه الفترة</p>';
}
