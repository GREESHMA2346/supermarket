// ======================================
// public/js/customer.js
// - Guards customer-only shop page
// - Loads and filters products
// - Manages a small in-memory cart and performs checkout
// - Note: Product lists and checkout are requested from backend routes
//   (/products, /checkout). The backend is the only place that talks to
//   MySQL (see server.js + db.js). Frontend never connects to DB directly.
// ======================================
// ===========================
// 🧍 Authentication Check
// ===========================
const token = localStorage.getItem('token');
const role = localStorage.getItem('role');
if (!token || role !== 'customer') {
  window.location.href = '/login.html';
}
document.getElementById('customerName').textContent = localStorage.getItem('name') || 'Customer';

// ===========================
// 🔗 Elements
// ===========================
const productGrid    = document.getElementById('products');
const cartPanel      = document.getElementById('cartPanel');
const cartCountTop   = document.getElementById('cartCountTop');
const cartTotalTop   = document.getElementById('cartTotalTop');
const cartCountBar   = document.getElementById('cartCountBar');
const cartTotalBar   = document.getElementById('cartTotalBar');
const searchInput    = document.getElementById('search');
const categoryFilter = document.getElementById('categoryFilter');
const checkoutBtn    = document.getElementById('checkoutBtn');
const logoutBtn      = document.getElementById('logoutBtn');

// ===========================
// 🛒 State
// ===========================
const cart = new Map();
let productsCache = new Map();

// ===========================
// 🏷️ Load Categories
// ===========================
async function loadCategories() {
  try {
    const res = await fetch('/categories');
    const cats = await res.json();
    categoryFilter.innerHTML = `<option value="all">All Categories</option>` +
      cats.map(c => `<option value="${c}">${c}</option>`).join('');
  } catch {
    if (!categoryFilter.innerHTML.trim()) {
      categoryFilter.innerHTML = `<option value="all">All Categories</option>`;
    }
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

// Render a responsive grid of product cards
function renderProducts(products) {
  if (!Array.isArray(products) || products.length === 0) {
    productGrid.innerHTML = `<p class="col-span-full text-center text-gray-500 py-4">No products found</p>`;
    return;
  }

  productGrid.innerHTML = products.map(p => {
    const stock = Number(p.stock_qty) || 0;
    const price = Number(p.price) || 0;
    const disabled   = stock <= 0 ? 'disabled aria-disabled="true"' : '';
    const btnText    = stock <= 0 ? 'Out of Stock' : 'Add';
    const stockClass = stock > 10 ? 'text-green-600' : stock === 0 ? 'text-red-600' : 'text-orange-500';
    const safeName   = String(p.name).replace(/'/g, "\\'");
    return `
      <div class="bg-white rounded-lg shadow hover:scale-105 transition p-3 flex flex-col justify-between">
        <div>
          <h3 class="font-semibold">${p.name}</h3>
          <p class="text-sm text-gray-500">${p.category || ''}</p>
          <p class="font-bold mt-1">₹${price.toFixed(2)}</p>
          <p class="text-xs ${stockClass}">Stock: ${stock}</p>
        </div>
        <button ${disabled}
          onclick="addToCart(${p.product_id}, '${safeName}', ${price})"
          class="mt-2 ${stock <= 0 ? 'bg-gray-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700'} text-white px-3 py-1 rounded transition">
          ${btnText}
        </button>
      </div>
    `;
  }).join('');
}

// ===========================
// ➕ Add to Cart (respect stock)
// ===========================
window.addToCart = (id, name, price) => {
  const product   = productsCache.get(id);
  const available = product ? Number(product.stock_qty) : Infinity;

  const current = cart.get(id) || { name, price, qty: 0 };
  if (current.qty + 1 > available) {
    alert('Sorry, not enough stock available.');
    return;
  }
  current.qty += 1;
  cart.set(id, current);
  updateCart();
};

// ===========================
// 🧮 Update Cart UI (updates BOTH locations)
// ===========================
function updateCart() {
  const totalQty = [...cart.values()].reduce((a, c) => a + c.qty, 0);
  const totalAmt = [...cart.values()].reduce((a, c) => a + c.qty * c.price, 0);

  // Top summary
  if (cartCountTop) cartCountTop.textContent = totalQty;
  if (cartTotalTop) cartTotalTop.textContent = totalAmt.toFixed(2);

  // Sticky bar
  if (cartCountBar) cartCountBar.textContent = totalQty;
  if (cartTotalBar) cartTotalBar.textContent = totalAmt.toFixed(2);

  // Show/hide sticky bar
  if (cartPanel) cartPanel.classList.toggle('hidden', totalQty === 0);
}

// ===========================
// 🧾 Checkout
// ===========================
checkoutBtn.onclick = async () => {
  const items = [...cart.entries()].map(([id, item]) => ({ product_id: id, qty: item.qty }));
  if (items.length === 0) return;

  const res = await fetch('/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ items })
  });

  const data = await res.json();
  if (!res.ok) {
    alert(data.error || 'Checkout failed');
    return;
  }

  alert('✅ Order placed successfully!');
  cart.clear();
  updateCart();
  await loadProducts(); // refresh stock after order
};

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
// 🔍 Listeners
// ===========================
searchInput.addEventListener('input', loadProducts);
categoryFilter.addEventListener('change', loadProducts);
logoutBtn.onclick = () => { localStorage.clear(); window.location.href = '/login.html'; };

// ===========================
// 🚀 Init
// ===========================
(async () => {
  await loadCategories();
  await loadProducts();
  startPolling();
})();
