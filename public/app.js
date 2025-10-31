// =====================================================
// Public/app.js — Demo shop app helpers (not core flow)
// - Performs a simple auth guard
// - Renders products and a tiny cart UI
// - Sends checkout to the backend
// =====================================================
// ✅ Auth check at the top
const token = localStorage.getItem('token');
const role = localStorage.getItem('role');

if (!token || !role) {
  window.location.href = '/login.html';
}

// If not a customer, redirect to their proper page
if (role === 'admin') window.location.href = '/admin.html';
if (role === 'staff') window.location.href = '/staff.html';

// Base URL (empty string means same origin)
const API = ""; // same origin

const state = {
  products: [],
  cart: new Map(),
};

const el = {
  grid: document.getElementById("products"),
  cartBox: document.getElementById("cart"),
  cartItems: document.getElementById("cartItems"),
  cartCount: document.getElementById("cartCount"),
  total: document.getElementById("total"),
  checkoutBtn: document.getElementById("checkoutBtn"),
};

// 🔸 Auth badge (shows who is logged in)
(function mountAuthBadge(){
  const hdr = document.querySelector('header');
  if (!hdr) return;
  const span = document.createElement('div');
  span.id = 'authBadge';
  span.style.marginLeft = '12px';
  hdr.appendChild(span);
  renderAuthBadge();
})();

function renderAuthBadge() {
  const span = document.getElementById('authBadge');
  const name = localStorage.getItem('name');
  const role = localStorage.getItem('role');
  if (name && role) {
    span.innerHTML = `<span class="muted">${name} (${role})</span>
      <a href="#" id="logoutLink" style="margin-left:10px">Logout</a>`;
    const link = document.getElementById('logoutLink');
    link.onclick = (e)=>{ e.preventDefault(); localStorage.clear(); window.location.href = '/login.html'; };
  } else {
    span.innerHTML = `<a href="/login.html">Login</a>`;
  }
}

// 🔸 Load products
async function loadProducts(q="") {
  const r = await fetch(`/products${q ? `?q=${encodeURIComponent(q)}` : ""}`);
  state.products = await r.json();
  renderProducts();
}

// Render product cards into the grid
function renderProducts() {
  el.grid.innerHTML = "";
  state.products.forEach((p) => {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = `
      <h4 class="title">${p.name}</h4>
      <div class="muted">${p.category ?? ""}</div>
      <p class="muted">₹${Number(p.price).toFixed(2)} · Stock: ${p.stock_qty}</p>
      <button data-id="${p.product_id}">Add to cart</button>
    `;
    card.querySelector("button").onclick = () => addToCart(p.product_id);
    el.grid.appendChild(card);
  });

  if (!document.getElementById('searchBox')) {
    const container = document.querySelector('.container');
    const input = document.createElement('input');
    input.id = 'searchBox';
    input.placeholder = 'Search products...';
    input.style = 'width:100%;max-width:400px;margin:10px 0;padding:8px;border-radius:8px;border:1px solid #2a315b;background:#0f1220;color:#eaeefb';
    container.insertBefore(input, container.children[1]);
    input.addEventListener('input', (e)=> loadProducts(e.target.value));
  }
}

// 🔸 Cart operations
function addToCart(id) {
  const product = state.products.find((x) => x.product_id === id);
  if (!product) return;
  const item = state.cart.get(id) || { product, qty: 0 };
  if (item.qty >= product.stock_qty) return alert("No more stock.");
  item.qty++;
  state.cart.set(id, item);
  renderCart();
}

function changeQty(id, delta) {
  const item = state.cart.get(id);
  if (!item) return;
  const next = item.qty + delta;
  if (next <= 0) state.cart.delete(id);
  else if (next <= item.product.stock_qty) item.qty = next;
  renderCart();
}

function removeItem(id) {
  state.cart.delete(id);
  renderCart();
}

// Re-render the cart table and totals
function renderCart() {
  const items = [...state.cart.values()];
  el.cartBox.hidden = items.length === 0;

  const count = items.reduce((a, b) => a + b.qty, 0);
  el.cartCount.textContent = count;

  el.cartItems.innerHTML = `
    <table>
      <tr><th>Item</th><th>Qty</th><th>Price</th><th></th></tr>
      ${items
        .map(
          (i) => `
        <tr>
          <td>${i.product.name}</td>
          <td>
            <button data-dec="${i.product.product_id}">-</button>
            <span style="padding:0 6px">${i.qty}</span>
            <button data-inc="${i.product.product_id}">+</button>
          </td>
          <td>₹${(i.qty * Number(i.product.price)).toFixed(2)}</td>
          <td><button data-del="${i.product.product_id}">x</button></td>
        </tr>`
        )
        .join("")}
    </table>
  `;

  el.cartItems.querySelectorAll("[data-inc]").forEach(
    (b) => (b.onclick = () => changeQty(+b.dataset.inc, +1))
  );
  el.cartItems.querySelectorAll("[data-dec]").forEach(
    (b) => (b.onclick = () => changeQty(+b.dataset.dec, -1))
  );
  el.cartItems.querySelectorAll("[data-del]").forEach(
    (b) => (b.onclick = () => removeItem(+b.dataset.del))
  );

  const total = items.reduce(
    (sum, i) => sum + i.qty * Number(i.product.price),
    0
  );
  el.total.textContent = total.toFixed(2);
}

// 🔸 Checkout
el.checkoutBtn.onclick = async () => {
  const items = [...state.cart.values()].map((i) => ({
    product_id: i.product.product_id,
    qty: i.qty,
  }));
  if (items.length === 0) return;

  const r = await fetch(`/checkout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`,
    },
    body: JSON.stringify({ items }),
  });
  const data = await r.json();
  if (!r.ok) return alert(data.error || "Checkout failed");
  alert(`✅ Order placed!\nOrder ID: ${data.order_id}\nTotal: ₹${data.total}`);
  state.cart.clear();
  renderCart();
  loadProducts();
};

loadProducts();
renderAuthBadge();



