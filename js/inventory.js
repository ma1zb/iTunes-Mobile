function focusInvBarcodeScanner() {
  const el = document.getElementById('inv-barcode');
  if (!el) return;
  el.value = '';
  el.focus();
  showToast('جاهز — امسح الباركود بجهاز الماسح الآن');
}

function handleInvBarcodeEnter(inputEl) {
  const code = String(inputEl.value || '').trim();
  if (!code) return;
  const dup = db.products.find(p => p.barcode && normalizeCode(p.barcode) === normalizeCode(code));
  if (dup) {
    if (typeof playBeep === 'function') playBeep(false);
    showToast(`تنبيه: الباركود مسجل مسبقاً للصنف (${dup.name})`);
    return;
  }
  if (typeof playBeep === 'function') playBeep(true);
  showToast('تمت قراءة الباركود: ' + code);
  const nextEl = document.getElementById('inv-type')?.value === 'phone'
    ? document.getElementById('inv-imei')
    : document.getElementById('inv-qty');
  if (nextEl) nextEl.focus();
}

function generateBarcodeInto(inputId) {
  let code = '';
  for (let i = 0; i < 20; i++) {
    const rand = String(Math.floor(10000000000 + Math.random() * 89999999999));
    code = '629' + rand.slice(0, 10);
    if (!db.products.some(p => p.barcode && normalizeCode(p.barcode) === normalizeCode(code))) break;
  }
  document.getElementById(inputId).value = code;
  showToast('تم توليد باركود جديد');
}

function setInvFilter(f) {
  invFilter = f;
  document.querySelectorAll('.inv-filter-btn').forEach(b => {
    b.className = 'inv-filter-btn bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-lg font-semibold';
  });
  document.getElementById('inv-filter-' + f).className = 'inv-filter-btn bg-cyan-600 text-white px-3 py-1 rounded-lg font-semibold';
  renderInventoryTable();
}

function toggleImeiField() {
  const isPhone = document.getElementById('inv-type').value === 'phone';
  document.getElementById('inv-imei').classList.toggle('hidden', !isPhone);
}

function addProduct() {
  const type = document.getElementById('inv-type').value;
  const nameInput = document.getElementById('inv-name');
  const barcodeInput = document.getElementById('inv-barcode');
  const costInput = document.getElementById('inv-cost');
  const priceInput = document.getElementById('inv-price');

  const name = nameInput.value.trim();
  const barcode = barcodeInput.value.trim();
  const imei = document.getElementById('inv-imei').value.trim();
  const rawQty = parseInt(document.getElementById('inv-qty').value, 10);
  const qty = Number.isNaN(rawQty) ? 0 : Math.max(0, rawQty);
  const costRaw = costInput.value;
  const priceRaw = priceInput.value;
  const cost = parseFloat(costRaw);
  const price = parseFloat(priceRaw);
  const min = parseInt(document.getElementById('inv-min').value, 10) || 0;

  if (!name) {
    nameInput.focus();
    return alert('يرجى إدخال اسم الصنف');
  }

  if (barcode) {
    const dup = db.products.find(p => p.barcode && normalizeCode(p.barcode) === normalizeCode(barcode));
    if (dup) {
      if (typeof playBeep === 'function') playBeep(false);
      barcodeInput.focus();
      return alert(`لا يمكن تكرار الباركود — هذا الباركود مسجل مسبقاً للصنف: ${dup.name}`);
    }
  }

  const finalCost = (costRaw === '' || Number.isNaN(cost) || cost < 0) ? 0 : cost;
  const finalPrice = (priceRaw === '' || Number.isNaN(price) || price < 0) ? 0 : price;

  const newProduct = { id: Date.now(), type, name, barcode, imei, qty, cost: finalCost, price: finalPrice, min };
  db.products.push(newProduct);

  nameInput.value = '';
  barcodeInput.value = '';
  document.getElementById('inv-imei').value = '';
  document.getElementById('inv-qty').value = '';
  costInput.value = '';
  priceInput.value = '';

  saveDB('تمت إضافة الصنف للمخزون');
}

function openEditModal(id) {
  const p = db.products.find(x => x.id === id);
  if (!p) return;
  document.getElementById('edit-id').value = p.id;
  document.getElementById('edit-name').value = p.name;
  document.getElementById('edit-barcode').value = p.barcode || '';
  document.getElementById('edit-imei').value = p.imei || '';
  document.getElementById('edit-imei-wrap').classList.toggle('hidden', p.type !== 'phone');
  document.getElementById('edit-qty').value = p.qty;
  document.getElementById('edit-cost').value = p.cost;
  document.getElementById('edit-price').value = p.price;
  document.getElementById('edit-modal').classList.remove('hidden');
}

function closeEditModal() {
  document.getElementById('edit-modal').classList.add('hidden');
}

function saveProductEdit() {
  const id = Number(document.getElementById('edit-id').value);
  const p = db.products.find(x => x.id === id);
  if (!p) return;
  const name = document.getElementById('edit-name').value.trim();
  const barcode = document.getElementById('edit-barcode').value.trim();
  if (!name) return alert('يرجى إدخال اسم الصنف');

  if (barcode) {
    const dup = db.products.find(x => x.id !== id && x.barcode && normalizeCode(x.barcode) === normalizeCode(barcode));
    if (dup) {
      return alert(`لا يمكن تكرار الباركود — هذا الباركود مسجل مسبقاً للصنف: ${dup.name}`);
    }
  }

  p.name = name;
  p.barcode = barcode;
  if (p.type === 'phone') p.imei = document.getElementById('edit-imei').value.trim();
  p.qty = Math.max(0, parseInt(document.getElementById('edit-qty').value) || 0);
  p.cost = Math.max(0, parseFloat(document.getElementById('edit-cost').value) || 0);
  p.price = Math.max(0, parseFloat(document.getElementById('edit-price').value) || 0);
  closeEditModal();
  saveDB('تم تحديث بيانات الصنف');
}

function deleteProduct(id) {
  if (!confirm('حذف الصنف؟')) return;
  db.products = db.products.filter(p => p.id !== id);
  db.cart = db.cart.filter(c => !(c.kind === 'product' && c.id === id));
  saveDB('تم حذف الصنف');
}

function renderInventoryTable() {
  const q = normalizeCode(document.getElementById('inv-search')?.value || '');
  const list = db.products.filter(p => {
    if (invFilter === 'low' && !(p.qty <= p.min)) return false;
    if (invFilter !== 'all' && invFilter !== 'low' && p.type !== invFilter) return false;
    if (!q) return true;
    return (
      normalizeCode(p.name || '').includes(q) ||
      normalizeCode(p.barcode || '').includes(q) ||
      normalizeCode(p.imei || '').includes(q)
    );
  });
  document.getElementById('inventory-table').innerHTML = list.map(p => `
    <tr class="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
      <td class="p-2.5">${p.type === 'phone' ? 'هاتف' : 'إكسسوارات'}</td>
      <td class="p-2.5 font-bold">${escapeHtml(p.name)}</td>
      <td class="p-2.5 text-xs font-mono text-cyan-700 dark:text-cyan-300">${escapeHtml(p.barcode || '-')}</td>
      <td class="p-2.5 text-xs text-slate-500">${escapeHtml(p.imei || '-')}</td>
      <td class="p-2.5 font-bold ${p.qty <= p.min ? 'text-rose-600' : ''}">${p.qty}</td>
      <td class="p-2.5">${fmt(p.cost)}</td>
      <td class="p-2.5">${fmt(p.price)}</td>
      <td class="p-2.5 flex gap-3">
        <button onclick="openEditModal(${p.id})" class="text-cyan-600 dark:text-cyan-400 font-bold hover:underline">تعديل</button>
        <button onclick="deleteProduct(${p.id})" class="text-rose-500 font-bold hover:underline">حذف</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="8" class="p-4 text-center text-slate-400">لا توجد أصناف مطابقة</td></tr>';
}
