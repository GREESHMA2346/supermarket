// ======================================
// public/js/admin.js
// - Guards admin-only dashboard
// - Loads stats, recent orders, sales chart
// - Provides CRUD actions for products via modal
// - Note: All data is fetched from backend endpoints (/admin/*, /products).
//   The backend (server.js) connects to MySQL using db.js; frontend has no
//   direct DB connection.
// ======================================
const token = localStorage.getItem('token');
if (!token || localStorage.getItem('role') !== 'admin') {
  window.location.href = '/login.html';
}

document.getElementById('adminWho').textContent = localStorage.getItem('name');

const productTable = document.getElementById('productTable');
let editingProductId = null;

// =================== Load Stats ===================
// Fetch KPI metrics for the dashboard cards
async function loadStats() {
  const res = await fetch('/admin/stats', { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  document.getElementById('statProducts').textContent = data.total_products;
  document.getElementById('statOrders').textContent = data.total_orders;
  document.getElementById('statRevenue').textContent = `₹${data.total_revenue}`;
  document.getElementById('statLowStock').textContent = data.low_stock;
}

// =================== Recent Orders ===================
// Fetch the 10 most recent orders and render table rows
async function loadRecentOrders() {
  const res = await fetch('/admin/recent-orders', { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json();
  const tbody = document.getElementById('recentOrdersTable');
  tbody.innerHTML = data.length
    ? data.map(o => `<tr class="border-b">
        <td>${o.order_id}</td>
        <td>${o.customer_name || 'Walk-in'}</td>
        <td>${new Date(o.ordered_at).toLocaleString()}</td>
        <td>${o.item_count}</td>
        <td>₹${o.total_amount}</td>
      </tr>`).join('')
    : `<tr><td colspan="5" class="text-center py-4 text-gray-400">No recent orders</td></tr>`;
}

// =================== Sales Chart ===================
// Build a bar chart of daily sales for the past week using Chart.js
let salesChart;
async function loadSalesChart() {
  const res = await fetch('/admin/sales-chart', {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();

  const labels = data.map(d => d.order_date);
  const values = data.map(d => d.total_sales);

  const ctx = document.getElementById('salesChart').getContext('2d');
  if (salesChart) salesChart.destroy();

  salesChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Daily Sales (₹)',
        data: values,
        backgroundColor: '#2563eb',
        borderRadius: 5
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        y: {
          beginAtZero: true,
          ticks: { callback: (value) => `₹${value}` }
        }
      }
    }
  });
}

// =================== Load Products ===================
// Show all products in the dashboard table
async function loadProducts() {
  const res = await fetch('/products');
  const products = await res.json();
  productTable.innerHTML = products.length
    ? products.map(p => `
      <tr class="border-b">
        <td>${p.product_id}</td>
        <td>${p.name}</td>
        <td>${p.category || ''}</td>
        <td>₹${p.price}</td>
        <td>${p.stock_qty}</td>
        <td>
          <button onclick="openEditModal(${p.product_id}, '${p.name}', '${p.category}', ${p.price}, ${p.stock_qty})" class="text-blue-600 hover:underline">Edit</button>
          <button onclick="deleteProduct(${p.product_id})" class="text-red-600 hover:underline ml-2">Delete</button>
        </td>
      </tr>
    `).join('')
    : `<tr><td colspan="6" class="text-center py-4 text-gray-400">No products found</td></tr>`;
}

// =================== Add / Edit Modal ===================
// Open modal in add mode
function openAddModal() {
  editingProductId = null;
  document.getElementById('modalTitle').textContent = 'Add Product';
  document.getElementById('modalName').value = '';
  document.getElementById('modalCategory').value = '';
  document.getElementById('modalPrice').value = '';
  document.getElementById('modalStock').value = '';
  document.getElementById('productModal').classList.remove('hidden');
}

// Open modal in edit mode with existing values
function openEditModal(id, name, cat, price, stock) {
  editingProductId = id;
  document.getElementById('modalTitle').textContent = 'Edit Product';
  document.getElementById('modalName').value = name;
  document.getElementById('modalCategory').value = cat;
  document.getElementById('modalPrice').value = price;
  document.getElementById('modalStock').value = stock;
  document.getElementById('productModal').classList.remove('hidden');
}

// Close the modal
function closeModal() {
  document.getElementById('productModal').classList.add('hidden');
}

// =================== Save Product (Add or Edit) ===================
document.getElementById('modalSaveBtn').onclick = async () => {
  const name = document.getElementById('modalName').value;
  const category = document.getElementById('modalCategory').value;
  const price = parseFloat(document.getElementById('modalPrice').value);
  const stock = parseInt(document.getElementById('modalStock').value);

  if (!name || !price || isNaN(price) || isNaN(stock)) {
    alert('Please fill in all fields correctly');
    return;
  }

  const method = editingProductId ? 'PUT' : 'POST';
  const url = editingProductId ? `/admin/products/${editingProductId}` : `/admin/products`;

  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ name, category, price, stock })
  });

  if (!res.ok) {
    const data = await res.json();
    alert(data.error || 'Operation failed');
    return;
  }

  closeModal();
  loadProducts();
  loadStats();
};

// =================== Delete Product ===================
async function deleteProduct(id) {
  if (!confirm('Are you sure you want to delete this product?')) return;
  const res = await fetch(`/admin/products/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) alert('Delete failed');
  loadProducts();
  loadStats();
}

// =================== Logout ===================
function logout() {
  localStorage.clear();
  window.location.href = '/login.html';
}

// =================== Init ===================
loadStats();
loadRecentOrders();
loadProducts();
loadSalesChart();
