// public/admin-products.js
// Purpose: Lightweight admin product CRUD for the standalone Manage Products page
// - Reads table inputs
// - Calls /admin/products endpoints for list/create/update/delete
// - Renders a simple table with inline Edit/Delete actions
const API = "";

const els = {
  tbody: document.querySelector('#tbl tbody'),
  name: document.getElementById('pName'),
  cat: document.getElementById('pCat'),
  price: document.getElementById('pPrice'),
  stock: document.getElementById('pStock'),
  save: document.getElementById('saveBtn'),
  reset: document.getElementById('resetBtn'),
  editId: document.getElementById('editId'),
  formTitle: document.getElementById('formTitle'),
};

// Reset form to Add mode
function clearForm() {
  els.editId.value = "";
  els.name.value = "";
  els.cat.value = "";
  els.price.value = "";
  els.stock.value = "";
  els.formTitle.textContent = "Add Product";
}

// Fetch and render all products (admin endpoints are protected in admin.html via token)
async function loadProducts() {
  const r = await fetch(`${API}/admin/products`);
  const list = await r.json();
  els.tbody.innerHTML = list.map(p => `
    <tr>
      <td>${p.product_id}</td>
      <td>${p.name}</td>
      <td>${p.category ?? ""}</td>
      <td>₹${Number(p.price).toFixed(2)}</td>
      <td>${p.stock_qty}</td>
      <td>
        <button data-edit="${p.product_id}">Edit</button>
        <button data-del="${p.product_id}" class="danger">Delete</button>
      </td>
    </tr>
  `).join('');

  // Wire per-row buttons to edit/delete handlers
  els.tbody.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => startEdit(+b.dataset.edit, list));
  els.tbody.querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(+b.dataset.del));
}

// Load selected product data into the form for editing
function startEdit(id, list) {
  const p = list.find(x => x.product_id === id);
  if (!p) return;
  els.editId.value = p.product_id;
  els.name.value = p.name;
  els.cat.value = p.category ?? "";
  els.price.value = p.price;
  els.stock.value = p.stock_qty;
  els.formTitle.textContent = `Edit Product #${p.product_id}`;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Create or update a product based on whether editId is set
async function save() {
  const payload = {
    name: els.name.value.trim(),
    category: els.cat.value.trim() || null,
    price: Number(els.price.value),
    stock_qty: Number(els.stock.value),
  };
  if (!payload.name || isNaN(payload.price) || isNaN(payload.stock_qty)) {
    return alert('Fill name, price, stock.');
  }
  const id = els.editId.value;

  if (id) {
    const r = await fetch(`${API}/admin/products/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json();
    if (!r.ok) return alert(data.error || 'Update failed');
  } else {
    const r = await fetch(`${API}/admin/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await r.json();
    if (!r.ok) return alert(data.error || 'Create failed');
  }

  clearForm();
  loadProducts();
}

// Delete a product by id after confirmation
async function del(id) {
  if (!confirm(`Delete product #${id}?`)) return;
  const r = await fetch(`${API}/admin/products/${id}`, { method: 'DELETE' });
  const data = await r.json();
  if (!r.ok) return alert(data.error || 'Delete failed');
  loadProducts();
}

// Bind buttons
els.save.onclick = save;
els.reset.onclick = clearForm;

// Initialize page
clearForm();
loadProducts();
