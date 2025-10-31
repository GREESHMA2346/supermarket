// ===========================
// 🔐 Staff Auth Check
// ===========================
const token = localStorage.getItem('token');
const role  = localStorage.getItem('role');
if (!token || role !== 'staff') {
  window.location.href = '/login.html';
}

document.getElementById('staffName').textContent = localStorage.getItem('name') || 'Staff';

// ===========================
// 🔗 Elements
// ===========================
const productGrid    = document.getElementById('products');
const searchInput    = document.getElementById('search');
const categoryFilter = document.getElementById('categoryFilter');
const cartItemsWrap  = document.getElementById('cartItems');
const cartCount      = document.getElementById('cartCount');
const cartTotal      = document.getElementById('cartTotal');
const cartTotalSide  = document.getElementById('cartTotalSide');
const checkoutBtn    = document.getElementById('checkoutBtn');
const logoutBtn      = document.getElementById('logoutBtn');

// ===========================
// 🛒 State
// ===========================
const cart = new Map();                 // product_id -> { name, price, qty }
let productsCache = new Map();          // product_id -> product

// ===========================
// 🏷️ Load Categories
// ===========================
async function loadCategories() {
  try {
    const res  = await fetch('/categories');
    const cats = await res.json();
    categoryFilter.innerHTML = `<option value="all">All Categories</option>` +
      cats.map(c => `<option value="${c}">${c}</option>`).join('');
  } catch {
    // fallback
    categoryFilter.innerHTML = `<option value="all">All Categories</option>`;
  }
}

// ===========================
// 🛍️ Load Products
// ===========================
async function loadProducts() {
  const q   = (searchInput?.value || '').trim();
  const cat = (categoryFilter?.value || 'all');

  let url = `/products`;
  const params = [];
  if (q) params.push(`q=${encodeURIComponent(q)}`);
  if (cat && cat !== 'all') params.push(`category=${encodeURIComponent(cat)}`);
  if (params.length) url += `?${params.join('&')}`;

  const res = await fetch(url);
  const products = await res.json();

  productsCache = new Map(products.map(p => [p.product_id, p]));
  renderProducts(products);
}

function renderProducts(products) {
  if (!Array.isArray(products) || products.length === 0) {
    productGrid.innerHTML = `<p class="col-span-full text-center text-gray-500 py-4">No products found</p>`;
    return;
  }

  productGrid.innerHTML = products.map(p => {
    const stock = Number(p.stock_qty) || 0;
    const price = Number(p.price) || 0;
    const disabled = stock <= 0 ? 'disabled aria-disabled="true"' : '';
    const btnText  = stock <= 0 ? 'Out of Stock' : 'Add';
    const stockClass = stock > 10 ? 'text-green-600' : stock === 0 ? 'text-red-600' : 'text-orange-500';
    const safeName = String(p.name).replace(/'/g, "\\'");
    return `
      <div class="bg-white rounded-lg shadow p-3 flex flex-col justify-between">
        <div>
          <h3 class="font-semibold">${p.name}</h3>
          <p class="text-sm text-gray-500">${p.category || ''}</p>
          <p class="font-bold mt-1">₹${price.toFixed(2)}</p>
          <p class="text-xs ${stockClass}">Stock: ${stock}</p>
        </div>
        <button ${disabled}
          onclick="addToCart(${p.product_id}, '${safeName}', ${price})"
          class="mt-2 ${stock <= 0 ? 'bg-gray-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} text-white px-3 py-1 rounded">
          ${btnText}
        </button>
      </div>
    `;
  }).join('');
}

// ===========================
// ➕ Add / Change / Remove
// ===========================
window.addToCart = (id, name, price) => {
  const product = productsCache.get(id);
  const available = product ? Number(product.stock_qty) : Infinity;

  const current = cart.get(id) || { name, price, qty: 0 };
  if (current.qty + 1 > available) {
    alert('Not enough stock.');
    return;
  }
  current.qty += 1;
  cart.set(id, current);
  updateCart();
};

function changeQty(id, delta) {
  const it = cart.get(id);
  if (!it) return;
  const next = it.qty + delta;
  if (next <= 0) cart.delete(id);
  else it.qty = next;
  updateCart();
}

function removeItem(id) {
  cart.delete(id);
  updateCart();
}

function updateCart() {
  const items = [...cart.entries()].map(([id, it]) => ({ id, ...it }));
  const totalQty = items.reduce((a, c) => a + c.qty, 0);
  const totalAmt = items.reduce((a, c) => a + c.qty * c.price, 0);

  cartCount.textContent = totalQty;
  cartTotal.textContent = totalAmt.toFixed(2);
  cartTotalSide.textContent = totalAmt.toFixed(2);

  if (items.length === 0) {
    cartItemsWrap.innerHTML = `<p class="text-gray-500">Cart is empty</p>`;
    return;
  }

  cartItemsWrap.innerHTML = items.map(i => `
    <div class="flex items-center justify-between border-b pb-2">
      <div>
        <div class="font-medium">${i.name}</div>
        <div class="text-xs text-gray-500">₹${i.price.toFixed(2)} × ${i.qty} = ₹${(i.price*i.qty).toFixed(2)}</div>
      </div>
      <div class="flex items-center gap-2">
        <button class="px-2 border rounded" data-dec="${i.id}">-</button>
        <span>${i.qty}</span>
        <button class="px-2 border rounded" data-inc="${i.id}">+</button>
        <button class="text-red-600 hover:underline" data-del="${i.id}">Remove</button>
      </div>
    </div>
  `).join('');

  cartItemsWrap.querySelectorAll('[data-inc]').forEach(b => b.onclick = () => changeQty(+b.dataset.inc, +1));
  cartItemsWrap.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => changeQty(+b.dataset.dec, -1));
  cartItemsWrap.querySelectorAll('[data-del]').forEach(b => b.onclick = () => removeItem(+b.dataset.del));
}

// ===========================
// 🧾 Checkout (staff order; customer_id stays null on server)
// ===========================
checkoutBtn.onclick = async () => {
  const items = [...cart.entries()].map(([id, it]) => ({ product_id: id, qty: it.qty }));
  if (items.length === 0) return;

  try {
    const res = await fetch('/checkout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ items })
    });

    const data = await res.json();
    if (!res.ok) {
      alert(data.error || 'Checkout failed');
      return;
    }

    alert(`✅ Order placed! Order ID: ${data.order_id}\nTotal: ₹${Number(data.total).toFixed(2)}`);
    cart.clear();
    updateCart();
    await loadProducts(); // refresh stock
  } catch (e) {
    console.error('[STAFF CHECKOUT]', e);
    alert('Checkout failed.');
  }
};

// ===========================
// 🔍 Listeners
// ===========================
searchInput.addEventListener('input', loadProducts);
categoryFilter.addEventListener('change', loadProducts);
logoutBtn.onclick = () => { localStorage.clear(); window.location.href = '/login.html'; };

// ===========================
// 🔁 Keep products fresh
// ===========================
let poll;
function startPolling(){ stopPolling(); poll = setInterval(loadProducts, 10000); }
function stopPolling(){ if (poll) clearInterval(poll); }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { loadProducts(); startPolling(); }
  else stopPolling();
});
window.addEventListener('focus', () => loadProducts());

// ===========================
// 🚀 Init
// ===========================
(async () => {
  await loadCategories();
  await loadProducts();
  startPolling();
})();
