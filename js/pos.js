function toggleAutoScan() {
  autoScanEnabled = !autoScanEnabled;
  const btn = document.getElementById('autoscan-toggle-btn');
  const dot = document.getElementById('scanner-dot');
  if (autoScanEnabled) {
    btn.textContent = 'استماع تلقائي: مفعل';
    btn.className = 'px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold transition';
    dot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
    showToast('تم تفعيل الاستماع التلقائي للماسح');
  } else {
    btn.textContent = 'استماع تلقائي: متوقف';
    btn.className = 'px-3 py-2 rounded-xl bg-slate-400 text-white text-xs font-bold transition';
    dot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400';
    showToast('تم إيقاف الاستماع التلقائي');
  }
}

function handleBarcodeScan(rawCode) {
  const code = normalizeCode(rawCode);
  if (!code) return;
  const product = db.products.find(p =>
    (p.barcode && normalizeCode(p.barcode) === code) ||
    (p.imei && normalizeCode(p.imei) === code)
  );
  if (!product) {
    playBeep(false);
    showToast(`لم يُعثر على صنف بالباركود: ${rawCode.trim()}`);
    return;
  }
  if (product.qty <= 0) {
    playBeep(false);
    showToast(`الصنف (${product.name}) نفدت كميته`);
    return;
  }
  const posSec = document.getElementById('tab-pos');
  if (posSec.classList.contains('hidden')) switchTab('pos');
  addToCart(product.id);
  playBeep(true);
  showToast(`تمت إضافة: ${product.name}`);
}

document.addEventListener('keydown', (e) => {
  if (!autoScanEnabled) return;
  const active = document.activeElement;
  const isBarcodeField = active && active.id === 'pos-barcode-input';
  const isInvBarcodeField = active && active.id === 'inv-barcode';
  const isOtherEditable = active && !isBarcodeField && !isInvBarcodeField && (
    active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT' || active.isContentEditable
  );
  if (isOtherEditable || isInvBarcodeField) return;

  const now = Date.now();
  if (now - scanLastTime > 120) scanBuffer = '';
  scanLastTime = now;

  if (e.key === 'Enter') {
    if (scanBuffer.length >= 3 && !isBarcodeField) {
      const scanned = scanBuffer;
      scanBuffer = '';
      const invSec = document.getElementById('tab-inventory');
      if (invSec && !invSec.classList.contains('hidden')) {
        const invBc = document.getElementById('inv-barcode');
        if (invBc) {
          invBc.value = scanned.trim();
          handleInvBarcodeEnter(invBc);
          return;
        }
      }
      handleBarcodeScan(scanned);
    } else {
      scanBuffer = '';
    }
    return;
  }

  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    scanBuffer += e.key;
  }
});

function setPosFilter(f) {
  posFilter = f;
  document.querySelectorAll('.pos-filter-btn').forEach(b => {
    b.className = 'pos-filter-btn bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg font-semibold';
  });
  document.getElementById('pos-filter-' + f).className = 'pos-filter-btn bg-cyan-600 text-white px-2.5 py-1 rounded-lg font-semibold';
  renderPosItems();
}

function addToCart(id) {
  const p = db.products.find(x => x.id === id);
  if (!p || p.qty <= 0) return alert('الكمية غير متوفرة');
  const existing = db.cart.find(c => c.kind === 'product' && c.id === id);
  if (existing) {
    if (p.type === 'phone') return alert('الهاتف يُضاف قطعة واحدة فقط');
    if (existing.qty + 1 > p.qty) return alert('لا توجد كمية كافية');
    existing.qty++;
  } else {
    db.cart.push({ kind: 'product', id: p.id, maxQty: p.qty, name: p.name + (p.imei ? ` (${p.imei.slice(-4)})` : ''), qty: 1, cost: p.cost, price: p.price });
  }
  renderCart();
  playBeep(true);
  showToast('أُضيف للفاتورة');
}

function previewPosCreditTotal() {
  const amtEl = document.getElementById('pos-credit-amount');
  const prevEl = document.getElementById('pos-credit-preview');
  if (!amtEl || !prevEl) return;
  const { base, profit, total } = calcCreditFromBase(amtEl.value);
  if (base <= 0) {
    prevEl.classList.add('hidden');
    prevEl.textContent = '';
    return;
  }
  prevEl.classList.remove('hidden');
  prevEl.textContent = `الأساسي: ${fmt(base)} + العمولة (20%): ${fmt(profit)} = الإجمالي للزبون: ${fmt(total)}`;
}

function addCreditToCart() {
  const amountInput = document.getElementById('pos-credit-amount');
  const noteInput = document.getElementById('pos-credit-note');
  const { base, profit, total } = calcCreditFromBase(amountInput.value);
  const note = noteInput.value.trim();
  if (base <= 0) {
    amountInput.focus();
    showToast('أدخل مبلغ التحويل الأساسي أولاً');
    return;
  }
  db.cart.push({
    kind: 'credit',
    id: 'cr-' + Date.now(),
    name: `تحويل رصيد (${fmt(base)})${note ? ' - ' + note : ''}`,
    qty: 1,
    cost: base,
    price: total
  });
  amountInput.value = '';
  noteInput.value = '';
  previewPosCreditTotal();
  renderCart();
  playBeep(true);
  showToast(`أُضيف تحويل الرصيد — الإجمالي مع 20%: ${fmt(total)}`);
}

function addPerfumeToCart() {
  const priceInput = document.getElementById('pos-perfume-price');
  const nameInput = document.getElementById('pos-perfume-name');
  const sizeInput = document.getElementById('pos-perfume-size');
  const price = parseFloat(priceInput.value) || 0;
  const name = nameInput.value.trim() || 'عطر';
  const size = sizeInput.value.trim();
  if (price <= 0) {
    priceInput.focus();
    showToast('أدخل سعر بيع العطر أولاً');
    return;
  }
  const profit = Math.round(price * 0.35);
  const label = `🧴 ${name}${size ? ` (${size})` : ''}`;
  db.cart.push({ kind: 'perfume', id: 'pf-' + Date.now(), name: label, qty: 1, cost: price - profit, price });
  priceInput.value = '';
  nameInput.value = '';
  sizeInput.value = '';
  renderCart();
  playBeep(true);
  showToast('أُضيف العطر للفاتورة');
}

function updateCartPrice(idx, val) {
  const newPrice = Math.max(0, parseFloat(val) || 0);
  const item = db.cart[idx];
  if (!item) return;
  if (item.kind === 'credit') {
    // السعر المعدّل هو السعر النهائي للزبون (بعد +20%)، فتُحسب التكلفة الأساسية عكسياً
    item.price = newPrice;
    item.cost = Math.round(newPrice / 1.20);
  } else if (item.kind === 'perfume') {
    item.price = newPrice;
    item.cost = newPrice - Math.round(newPrice * 0.35);
  } else {
    item.price = newPrice;
  }
  renderCartTotals();
}

function updateCartQty(idx, val) {
  const item = db.cart[idx];
  if (!item) return;
  let q = Math.max(1, parseInt(val) || 1);
  if (item.kind === 'product' && item.maxQty) q = Math.min(q, item.maxQty);
  item.qty = q;
  renderCartTotals();
}

function removeFromCart(idx) {
  db.cart.splice(idx, 1);
  renderCart();
}

function clearCart() {
  if (!db.cart.length) return;
  db.cart = [];
  renderCart();
  showToast('تم تفريغ الفاتورة');
}

function renderPosDebtorSelect() {
  const q = (document.getElementById('pos-debtor-search')?.value || '').trim().toLowerCase();
  const selectEl = document.getElementById('pos-debtor-select');
  const prevVal = selectEl.value;
  const matches = db.debtors.filter(d =>
    String(d.name || '').toLowerCase().includes(q) ||
    String(d.phone || '').toLowerCase().includes(q)
  );
  if (!matches.length) {
    selectEl.innerHTML = '<option value="">لا يوجد مدين مطابق للبحث</option>';
    return;
  }
  selectEl.innerHTML = matches.map(d => `<option value="${d.id}">${escapeHtml(d.name)} — ${escapeHtml(d.phone || 'بدون هاتف')} (عليه: ${fmt(d.balance)})</option>`).join('');
  if (matches.some(d => String(d.id) === prevVal)) selectEl.value = prevVal;
}

function toggleDebtorSelect() {
  const isDebt = document.getElementById('pos-payment').value === 'debt';
  document.getElementById('pos-debtor-box').classList.toggle('hidden', !isDebt);
  if (isDebt) {
    renderPosDebtorSelect();
    setTimeout(() => document.getElementById('pos-debtor-search')?.focus(), 50);
  }
}

function checkout(printAfterSave = false) {
  if (!db.cart.length) return alert('الفاتورة فارغة');
  const payment = document.getElementById('pos-payment').value;
  const note = document.getElementById('pos-note').value.trim();
  const total = db.cart.reduce((s, i) => s + i.price * i.qty, 0);
  const profit = db.cart.reduce((s, i) => s + (i.price - i.cost) * i.qty, 0);
  let debtorName = '';
  const dt = nowDateTimeAr();

  if (payment === 'debt') {
    const dId = parseInt(document.getElementById('pos-debtor-select').value);
    const debtor = db.debtors.find(d => d.id === dId);
    if (!debtor) return alert('اختر مديناً أولاً');
    debtor.balance += total;
    debtor.history.push({ id: Date.now(), isoDate: todayISO(), date: new Date().toLocaleDateString('ar-SY'), dateTime: dt, desc: `فاتورة بيع آجل${note ? ' (' + note + ')' : ''}`, debit: total, credit: 0, balance: debtor.balance });
    debtorName = debtor.name;
  }

  db.cart.forEach(item => {
    if (item.kind === 'product') {
      const p = db.products.find(x => x.id === item.id);
      if (p) p.qty = Math.max(0, p.qty - item.qty);
    }
  });

  const hasCredit = db.cart.some(i => i.kind === 'credit');
  const hasPerfume = db.cart.some(i => i.kind === 'perfume');
  const itemsText = db.cart.map(i => `${i.name} ×${i.qty}`).join('، ');
  const cartSnapshot = db.cart.map(i => ({
    id: i.id,
    kind: i.kind,
    name: i.name,
    qty: i.qty,
    cost: i.cost,
    price: i.price,
    lineTotal: i.price * i.qty,
    lineProfit: (i.price - i.cost) * i.qty
  }));
  const saleRecord = {
    id: Date.now(),
    isoDate: todayISO(),
    date: new Date().toLocaleDateString('ar-SY'),
    dateTime: dt,
    category: db.cart.every(i => i.kind === 'credit') ? 'credit' : ((hasCredit || hasPerfume) ? 'mixed' : 'sale'),
    desc: `${itemsText}${note ? ' — ملاحظة: ' + note : ''}`,
    note,
    items: cartSnapshot,
    total,
    profit,
    payment,
    debtorName
  };
  db.sales.unshift(saleRecord);

  db.cart = [];
  document.getElementById('pos-note').value = '';
  saveDB(printAfterSave ? 'تم حفظ الفاتورة وفتح الطباعة' : 'تم حفظ الفاتورة بنجاح');
  if (printAfterSave) {
    openInvoicePrintModal(saleRecord);
    setTimeout(() => window.print(), 250);
  }
}

const SHOP_INFO = {
  name: 'iTunes Mobile',
  phone: '0949342859',
  address: 'درعا — الغاريّة الشرقية / الشارع الرئيسي'
};

function openInvoicePrintModal(sale) {
  if (!sale) return;
  const payMap = { cash: 'نقدي ', shamcash: 'شام كاش', debt: `دين / آجل (${sale.debtorName || '-'})` };
  const items = Array.isArray(sale.items) && sale.items.length
    ? sale.items
    : [{ name: sale.desc, qty: 1, price: sale.total, lineTotal: sale.total }];

  document.getElementById('inv-print-shop-name').textContent = SHOP_INFO.name;
  document.getElementById('inv-print-shop-phone').textContent = `الجوال: ${SHOP_INFO.phone}`;
  document.getElementById('inv-print-shop-address').textContent = `العنوان: ${SHOP_INFO.address}`;
  document.getElementById('inv-print-id').textContent = `#${sale.id}`;
  document.getElementById('inv-print-date').textContent = formatDateTimeDisplay(sale);

  document.getElementById('inv-print-meta').innerHTML = `
    <div><span class="text-slate-500">طريقة الدفع:</span> <strong>${escapeHtml(payMap[sale.payment] || sale.payment)}</strong></div>
    <div><span class="text-slate-500">العميل:</span> <strong>${escapeHtml(sale.debtorName || 'زبون نقدي')}</strong></div>
  `;

  document.getElementById('inv-print-items').innerHTML = items.map(it => `
    <tr class="border-b border-slate-200">
      <td class="p-2 font-semibold">${escapeHtml(it.name)}</td>
      <td class="p-2 text-center">${it.qty}</td>
      <td class="p-2">${fmt(it.price)}</td>
      <td class="p-2 font-bold">${fmt(it.lineTotal ?? (it.price * it.qty))}</td>
    </tr>
  `).join('');

  document.getElementById('inv-print-total').textContent = fmt(sale.total);
  const noteEl = document.getElementById('inv-print-note');
  if (sale.note) {
    noteEl.textContent = `ملاحظة: ${sale.note}`;
    noteEl.classList.remove('hidden');
  } else {
    noteEl.classList.add('hidden');
  }

  document.getElementById('invoice-print-modal').classList.remove('hidden');
}

function closeInvoicePrintModal() {
  document.getElementById('invoice-print-modal').classList.add('hidden');
}

function previewCreditProfit() {
  const amt = parseFloat(document.getElementById('credit-amount').value) || 0;
  const { base, profit, total } = calcCreditFromBase(amt);
  const el = document.getElementById('credit-profit-preview');
  if (!el) return;
  if (base <= 0) {
    el.textContent = '0';
  } else {
    el.textContent = `العمولة (20%): ${fmt(profit)} — الإجمالي للزبون: ${fmt(total)}`;
  }
}

function recordStandaloneCredit() {
  const { base, profit, total } = calcCreditFromBase(document.getElementById('credit-amount').value);
  const note = document.getElementById('credit-note').value.trim();
  const payment = document.getElementById('credit-payment').value;
  if (base <= 0) return alert('أدخل مبلغ التحويل الأساسي');
  db.sales.unshift({
    id: Date.now(),
    isoDate: todayISO(),
    date: new Date().toLocaleDateString('ar-SY'),
    dateTime: nowDateTimeAr(),
    category: 'credit',
    desc: `تحويل رصيد (${fmt(base)})${note ? ' - ' + note : ''}`,
    total,
    profit,
    payment
  });
  document.getElementById('credit-amount').value = '';
  document.getElementById('credit-note').value = '';
  previewCreditProfit();
  saveDB(`تم تسجيل تحويل الرصيد — الإجمالي: ${fmt(total)}`);
}

// --- الصيانة (مع فلترة يوم/شهر/سنة وعداد الإجمالي) ---
function setMaintPeriod(p) {
  maintPeriod = p;
  document.querySelectorAll('.maint-period-btn').forEach(b => {
    b.className = 'maint-period-btn text-slate-600 dark:text-slate-300 px-3.5 py-1.5 rounded-lg transition';
  });
  document.getElementById('maint-period-' + p).className = 'maint-period-btn bg-amber-500 text-white px-3.5 py-1.5 rounded-lg transition';
  document.getElementById('maint-day-picker').classList.toggle('hidden', p !== 'day');
  document.getElementById('maint-month-picker').classList.toggle('hidden', p !== 'month');
  document.getElementById('maint-year-picker').classList.toggle('hidden', p !== 'year');
  const labels = { day: 'عرض صيانة اليوم', month: 'عرض صيانة الشهر', year: 'عرض صيانة السنة' };
  const labelEl = document.getElementById('maint-period-label');
  if (labelEl) labelEl.textContent = labels[p];
  renderMaintenance();
}

function resetMaintToToday() {
  const now = todayISO();
  const dEl = document.getElementById('maint-day-picker');
  if (dEl) dEl.value = now;
  setMaintPeriod('day');
}

function matchesMaintPeriod(isoDate) {
  const now = todayISO();
  const d = isoDate || now;
  const dayVal = document.getElementById('maint-day-picker')?.value || now;
  const monthVal = document.getElementById('maint-month-picker')?.value || now.slice(0, 7);
  const yearVal = document.getElementById('maint-year-picker')?.value || now.slice(0, 4);
  if (maintPeriod === 'day') return d === dayVal;
  if (maintPeriod === 'month') return d.startsWith(monthVal);
  return d.startsWith(yearVal);
}

function initMaintPickers() {
  if (document.getElementById('maint-day-picker')) {
    populatePickers('maint-day-picker', 'maint-month-picker', 'maint-year-picker');
  }
}

function renderMaintenance() {
  const tableEl = document.getElementById('maintenance-table');
  if (!tableEl) return;
  initMaintPickers();

  const list = db.sales.filter(s => s.category === 'maintenance' && matchesMaintPeriod(s.isoDate));
  const listIds = new Set(list.map(s => Number(s.id)));

  // 1) مرتجعات مرتبطة برقم العملية الأصلية (refSaleId)
  const returnedProfitByRef = {};
  const fullyReturnedIds = new Set();
  let unlinkedMaintRefundProfit = 0;

  (db.sales || []).forEach(s => {
    if (s.category !== 'return' || !matchesMaintPeriod(s.isoDate)) return;

    const hasMaintItem = Array.isArray(s.items) && s.items.some(it => it.kind === 'maintenance');
    const descText = String(s.desc || '');
    const looksLikeMaintReturn = hasMaintItem || descText.includes('صيانة');
    if (!looksLikeMaintReturn) return;

    const refundProfit = Math.abs(Number(s.profit) || 0);

    if (s.refSaleId) {
      const refId = Number(s.refSaleId);
      returnedProfitByRef[refId] = (returnedProfitByRef[refId] || 0) + refundProfit;
      const orig = (db.sales || []).find(o => Number(o.id) === refId && o.category === 'maintenance');
      if (hasMaintItem || (orig && returnedProfitByRef[refId] >= (Number(orig.profit) || 0))) {
        fullyReturnedIds.add(refId);
      }
    } else {
      // مرتجع صيانة قديم أو مسجل بدون refSaleId
      unlinkedMaintRefundProfit += refundProfit;
    }
  });

  // إجمالي الربح بعد خصم المرتجعات المرتبطة + أي مرتجع صيانة غير مربوط
  let totalProfit = list.reduce((sum, s) => {
    const origProfit = Number(s.profit) || 0;
    const refunded = returnedProfitByRef[Number(s.id)] || 0;
    return sum + Math.max(0, origProfit - refunded);
  }, 0);

  if (unlinkedMaintRefundProfit > 0) {
    totalProfit = Math.max(0, totalProfit - unlinkedMaintRefundProfit);
  }

  // عدد العمليات النشطة (غير المُرجعة بالكامل)
  const count = list.filter(s => !fullyReturnedIds.has(Number(s.id))).length;

  const summaryEl = document.getElementById('maintenance-summary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-amber-500">
        <div class="text-xs text-slate-500">إجمالي مبلغ الصيانة (للفترة المحددة)</div>
        <div class="text-2xl font-extrabold mt-1 text-amber-600 dark:text-amber-400">${fmt(totalProfit)}</div>
      </div>
      <div class="bg-white dark:bg-slate-900 rounded-2xl shadow-sm p-4 border-r-4 border-cyan-600">
        <div class="text-xs text-slate-500">عدد عمليات الصيانة (للفترة المحددة)</div>
        <div class="text-2xl font-extrabold mt-1">${fmt(count)}</div>
      </div>
    `;
  }

  tableEl.innerHTML = list.map(s => {
    const refunded = returnedProfitByRef[Number(s.id)] || 0;
    const netProfit = Math.max(0, (Number(s.profit) || 0) - refunded);
    const isReturned = fullyReturnedIds.has(Number(s.id));
    return `
      <tr class="border-b border-slate-100 dark:border-slate-800 ${isReturned ? 'opacity-60' : ''}">
        <td class="p-2.5 whitespace-nowrap">${formatDateTimeDisplay(s)}</td>
        <td class="p-2.5">
          ${escapeHtml(s.desc)}
          ${refunded > 0 ? `<span class="mr-2 text-[11px] px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold">${isReturned ? 'مُرجعة' : `مرتجع: ${fmt(refunded)}`}</span>` : ''}
        </td>
        <td class="p-2.5 text-emerald-600 font-bold">${fmt(netProfit)}</td>
        <td class="p-2.5">${s.payment === 'shamcash' ? 'شام كاش' : 'كاش'}</td>
        <td class="p-2.5"><button onclick="openSaleDetails(${s.id})" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition">تفاصيل</button></td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="5" class="p-4 text-center text-slate-400">لا توجد عمليات صيانة في هذه الفترة</td></tr>';
}

  tableEl.innerHTML = list.map(s => `
    <tr class="border-b border-slate-100 dark:border-slate-800">
      <td class="p-2.5 whitespace-nowrap">${formatDateTimeDisplay(s)}</td>
      <td class="p-2.5">${escapeHtml(s.desc)}</td>
      <td class="p-2.5 text-emerald-600 font-bold">${fmt(s.profit)}</td>
      <td class="p-2.5">${s.payment === 'shamcash' ? 'شام كاش' : 'كاش'}</td>
      <td class="p-2.5"><button onclick="openSaleDetails(${s.id})" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition">تفاصيل</button></td>
    </tr>
  `).join('') || '<tr><td colspan="5" class="p-4 text-center text-slate-400">لا توجد عمليات صيانة في هذه الفترة</td></tr>';
}

function recordMaintenance() {
  const note = document.getElementById('maint-note').value.trim();
  const profit = parseFloat(document.getElementById('maint-profit').value) || 0;
  const payment = document.getElementById('maint-payment').value;
  if (profit <= 0) return alert('أدخل قيمة المربح الصافي للصيانة');
  db.sales.unshift({ id: Date.now(), isoDate: todayISO(), date: new Date().toLocaleDateString('ar-SY'), dateTime: nowDateTimeAr(), category: 'maintenance', desc: `صيانة: ${note || 'بدون تفاصيل'}`, total: profit, profit, payment });
  document.getElementById('maint-note').value = '';
  document.getElementById('maint-profit').value = '';
  saveDB('تم تسجيل عملية الصيانة');
}

function renderPosItems() {
  const q = normalizeCode(document.getElementById('pos-search').value || '');
  const items = db.products.filter(p => {
    if (p.qty <= 0) return false;
    if (posFilter !== 'all' && p.type !== posFilter) return false;
    return normalizeCode(p.name).includes(q) || normalizeCode(p.barcode || '').includes(q) || normalizeCode(p.imei || '').includes(q);
  });
  document.getElementById('pos-items-grid').innerHTML = items.map(p => `
    <button onclick="addToCart(${p.id})" class="card-hover text-right border border-slate-200 dark:border-slate-700 rounded-xl p-3 hover:border-cyan-500 hover:bg-cyan-50/50 dark:hover:bg-slate-800 transition">
      <div class="flex items-center justify-between gap-1">
        <span class="font-bold text-sm truncate">${escapeHtml(p.name)}</span>
        <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">${p.type === 'phone' ? 'هاتف' : 'إكسسوارات'}</span>
      </div>
      <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${p.barcode ? 'BC: ' + escapeHtml(p.barcode) : (p.type === 'phone' ? 'IMEI: ' + escapeHtml(p.imei) : 'المتوفر: ' + p.qty)}</div>
      <div class="text-cyan-600 dark:text-cyan-400 font-bold text-sm mt-1.5">${fmt(p.price)}</div>
    </button>
  `).join('') || '<p class="text-slate-400 text-sm p-2 col-span-full">لا توجد أصناف مطابقة</p>';
}

function renderCartTotals() {
  const total = db.cart.reduce((s, i) => s + i.price * i.qty, 0);
  const profit = db.cart.reduce((s, i) => s + (i.price - i.cost) * i.qty, 0);
  document.getElementById('cart-total').textContent = fmt(total);
  document.getElementById('cart-profit').textContent = fmt(profit);
}

function renderCart() {
  const el = document.getElementById('cart-items');
  el.innerHTML = db.cart.map((i, idx) => `
    <div class="bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700 space-y-2">
      <div class="flex justify-between items-start gap-2">
        <div class="font-bold text-xs sm:text-sm">${escapeHtml(i.name)}</div>
        <button onclick="removeFromCart(${idx})" class="text-rose-500 font-bold px-1.5">✕</button>
      </div>
      <div class="grid grid-cols-2 gap-2 text-xs">
        <label class="flex items-center gap-1.5">
          <span class="text-slate-500">الكمية:</span>
          <input type="number" min="1" ${i.maxQty ? `max="${i.maxQty}"` : ''} value="${i.qty}" oninput="updateCartQty(${idx}, this.value)" class="w-full border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 bg-white dark:bg-slate-900 font-bold" />
        </label>
        <label class="flex items-center gap-1.5">
          <span class="text-slate-500">السعر:</span>
          <input type="number" min="0" value="${i.price}" oninput="updateCartPrice(${idx}, this.value)" class="w-full border border-slate-300 dark:border-slate-600 rounded-lg px-2 py-1 bg-white dark:bg-slate-900 font-bold text-cyan-700 dark:text-cyan-300" />
        </label>
      </div>
    </div>
  `).join('') || '<p class="text-slate-400 text-center py-6">الفاتورة فارغة — امسح باركوداً أو اختر صنفاً</p>';
  renderCartTotals();
}
