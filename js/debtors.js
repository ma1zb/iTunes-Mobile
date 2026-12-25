function addDebtor() {
  const name = document.getElementById('debtor-name').value.trim();
  const phone = document.getElementById('debtor-phone').value.trim();
  const init = parseFloat(document.getElementById('debtor-init').value) || 0;
  if (!name) return alert('أدخل اسم المدين');
  const dt = nowDateTimeAr();
  db.debtors.push({ id: Date.now(), name, phone, balance: init, history: init > 0 ? [{ id: Date.now(), isoDate: todayISO(), date: new Date().toLocaleDateString('ar-SY'), dateTime: dt, desc: 'رصيد افتتاحي', debit: init, credit: 0, balance: init }] : [] });
  document.getElementById('debtor-name').value = '';
  document.getElementById('debtor-phone').value = '';
  document.getElementById('debtor-init').value = '';
  saveDB('تمت إضافة المدين');
}

function openPayDebtModal(id) {
  const d = db.debtors.find(x => x.id === id);
  if (!d) return;
  document.getElementById('pay-debt-id').value = d.id;
  document.getElementById('pay-debt-subtitle').textContent = `المدين: ${d.name} — المتبقي عليه: ${fmt(d.balance)}`;
  document.getElementById('pay-debt-amount').value = '';
  document.getElementById('pay-debt-method').value = 'cash';
  document.getElementById('pay-debt-modal').classList.remove('hidden');
  setTimeout(() => document.getElementById('pay-debt-amount')?.focus(), 60);
}

function closePayDebtModal() {
  document.getElementById('pay-debt-modal').classList.add('hidden');
}

function confirmPayDebt() {
  const id = Number(document.getElementById('pay-debt-id').value);
  const d = db.debtors.find(x => x.id === id);
  if (!d) return;
  const amt = parseFloat(document.getElementById('pay-debt-amount').value) || 0;
  const payment = document.getElementById('pay-debt-method').value === 'shamcash' ? 'shamcash' : 'cash';
  if (amt <= 0) return alert('أدخل مبلغ الدفعة المستلمة');
  const methodLabel = payment === 'shamcash' ? 'شام كاش' : 'نقدي';
  d.balance -= amt;
  d.history.push({
    id: Date.now(),
    isoDate: todayISO(),
    date: new Date().toLocaleDateString('ar-SY'),
    dateTime: nowDateTimeAr(),
    desc: `سند قبض (دفعة - ${methodLabel})`,
    debit: 0,
    credit: amt,
    payment,
    balance: d.balance
  });
  closePayDebtModal();
  saveDB(`تم تسجيل الدفعة في صندوق ${methodLabel}`);
}

function renderDebtorsList() {
  const q = (document.getElementById('debtor-search')?.value || '').trim().toLowerCase();
  const filtered = db.debtors.filter(d =>
    String(d.name || '').toLowerCase().includes(q) ||
    String(d.phone || '').toLowerCase().includes(q)
  );

  document.getElementById('debtors-list').innerHTML = filtered.map(d => `
    <div class="card-hover bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 p-4">
      <div class="flex justify-between items-start border-b border-slate-100 dark:border-slate-800 pb-2 mb-2">
        <div><h3 class="font-bold text-base">${escapeHtml(d.name)}</h3><p class="text-xs text-slate-500">${escapeHtml(d.phone || '-')}</p></div>
        <div class="text-left"><div class="text-xs text-slate-500">المتبقي عليه</div><div class="font-extrabold text-lg text-violet-600 dark:text-violet-400">${fmt(d.balance)}</div></div>
      </div>
      <button onclick="openPayDebtModal(${d.id})" class="mb-3 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold px-3 py-1.5 rounded-xl">💵 تسجيل دفعة (سند قبض)</button>
      <div class="max-h-36 overflow-y-auto text-xs">
        ${d.history.map(h => `<div class="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800"><span>${formatDateTimeDisplay(h)} - ${escapeHtml(h.desc)}</span><span class="${h.credit ? 'text-emerald-600' : 'text-rose-600'} font-bold">${h.credit ? '-' + fmt(h.credit) : '+' + fmt(h.debit)}</span></div>`).join('')}
      </div>
    </div>
  `).join('') || '<div class="col-span-full bg-white dark:bg-slate-900 rounded-2xl p-6 text-center text-slate-400 text-sm">لا يوجد مدين مطابق للبحث</div>';
}
