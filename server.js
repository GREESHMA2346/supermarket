// ==========================
// 🧠 Imports & Config
// - Loads environment variables
// - Sets up Express app with CORS, JSON parsing, and static files
// - Configures JWT secret for auth
// - Important: The backend connects to MySQL via ./db (see below). The
//   frontend NEVER connects to the DB directly; it calls these HTTP routes.
// ==========================
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

// ==========================
// 🛢️ Database Connection
// - Connection pooling is handled in db.js
// - Importing db is sufficient; routes below use db.query / db.getConnection
//   to talk to MySQL. This is the server-side gateway to the database.
// ==========================


// ==========================
// 👮 Auth Middleware
// - Validates Bearer token from Authorization header
// - Optionally enforces role-based access when requiredRole is provided
// - On success, attaches decoded user to req.user and continues
// ==========================
function auth(requiredRole) {
  return (req, res, next) => {
    const header = req.headers.authorization;
    if (!header) return res.status(401).json({ error: 'No token' });
    const token = header.split(' ')[1];
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      if (requiredRole && decoded.role !== requiredRole) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      req.user = decoded;
      next();
    } catch (err) {
      return res.status(401).json({ error: 'Invalid token' });
    }
  };
}

// ==========================
// 👨‍💼 Fixed Admin & Staff
// - Simple hardcoded users for admin and staff login flows
// - Customer login uses the database instead
// ==========================
const ADMIN = {
  id: 9991,
  name: 'Super Admin',
  email: 'admin@example.com',
  password: '1234',
};

const STAFF = {
  id: 9992,
  name: 'Cashier One',
  email: 'staff@example.com',
  password: '1234',
};

// ==========================
// 🧾 Authentication Routes
// - /auth/login supports admin, staff (fixed), and customer (DB) roles
// - /auth/register allows customers to create accounts
// ==========================
app.post('/auth/login', async (req, res) => {
  const { email, password, role } = req.body;

  try {
    // Admin login
    if (role === 'admin') {
      if (email === ADMIN.email && password === ADMIN.password) {
        const token = jwt.sign({ id: ADMIN.id, name: ADMIN.name, role: 'admin' }, JWT_SECRET);
        return res.json({ token, name: ADMIN.name, role: 'admin' });
      }
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Staff login
    if (role === 'staff') {
      if (email === STAFF.email && password === STAFF.password) {
        const token = jwt.sign({ id: STAFF.id, name: STAFF.name, role: 'staff' }, JWT_SECRET);
        return res.json({ token, name: STAFF.name, role: 'staff' });
      }
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Customer login (checks DB, compares bcrypt hash)
    if (role === 'customer') {
      const [rows] = await db.query('SELECT * FROM customers WHERE email = ?', [email]);
      if (!rows.length) return res.status(401).json({ error: 'Invalid credentials' });

      const user = rows[0];
      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

      const token = jwt.sign(
        { id: user.customer_id, name: user.name, role: 'customer' },
        JWT_SECRET
      );
      return res.json({ token, name: user.name, role: 'customer' });
    }
  } catch (err) {
    console.error('[LOGIN]', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Check if email already exists
    const [exists] = await db.query('SELECT * FROM customers WHERE email = ?', [email]);
    if (exists.length) return res.status(400).json({ error: 'Email already registered' });

    // Hash password
    const hash = await bcrypt.hash(password, 10);

    await db.query(
      'INSERT INTO customers (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, hash]
    );

    res.json({ success: true, message: 'Registration successful' });
  } catch (err) {
    console.error('[REGISTER]', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// ==========================
// 🛍️ Products with Search & Filter
// - Supports optional query params: q (search), category (exact match)
// ==========================
app.get('/products', async (req, res) => {
  try {
    const search = req.query.q ? `%${req.query.q}%` : '%';
    const category = req.query.category && req.query.category !== 'all' ? req.query.category : null;

    let query = `SELECT * FROM products WHERE (name LIKE ? OR category LIKE ?)`;
    let params = [search, search];

    if (category) {
      query += ` AND category = ?`;
      params.push(category);
    }

    const [rows] = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error('[PRODUCTS]', err);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
});

// ==========================
// 🧾 Checkout
// - Requires auth (customer or staff/admin)
// - Validates items, calculates total, checks stock, inserts order and items,
//   decrements stock in a single DB transaction
// ==========================
app.post('/checkout', auth(), async (req, res) => {
  const { items } = req.body;
  if (!items || !Array.isArray(items) || !items.length) {
    return res.status(400).json({ error: 'Cart is empty' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const ids = items.map(i => i.product_id);
    const [products] = await conn.query(
      `SELECT product_id, price, stock_qty FROM products WHERE product_id IN (?)`,
      [ids]
    );

    let total = 0;
    for (const it of items) {
      const p = products.find(x => x.product_id === it.product_id);
      if (!p) throw new Error(`Invalid product ${it.product_id}`);
      if (it.qty > p.stock_qty) throw new Error(`Insufficient stock for ${p.product_id}`);
      total += Number(p.price) * Number(it.qty);
    }

    let customerId = null;
    if (req.user.role === 'customer') customerId = req.user.id;

    const [orderRes] = await conn.query(
      'INSERT INTO orders (customer_id, total_amount) VALUES (?, ?)',
      [customerId, total]
    );
    const orderId = orderRes.insertId;

    for (const it of items) {
      const p = products.find(x => x.product_id === it.product_id);
      await conn.query(
        'INSERT INTO order_items (order_id, product_id, quantity, price_each) VALUES (?, ?, ?, ?)',
        [orderId, it.product_id, it.qty, p.price]
      );
      await conn.query(
        'UPDATE products SET stock_qty = stock_qty - ? WHERE product_id = ?',
        [it.qty, it.product_id]
      );
    }

    await conn.commit();
    res.json({ success: true, order_id: orderId, total });
  } catch (err) {
    await conn.rollback();
    console.error('[CHECKOUT]', err);
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

// ==========================
// 📊 Admin Stats
// - Requires admin role
// - Returns counts for products, orders, revenue, and low-stock items
// ==========================
app.get('/admin/stats', auth('admin'), async (req, res) => {
  try {
    const [[p]] = await db.query('SELECT COUNT(*) AS total_products FROM products');
    const [[o]] = await db.query('SELECT COUNT(*) AS total_orders, COALESCE(SUM(total_amount),0) AS total_revenue FROM orders');
    const [[l]] = await db.query('SELECT COUNT(*) AS low_stock FROM products WHERE stock_qty < 10');

    res.json({
      total_products: p.total_products,
      total_orders: o.total_orders,
      total_revenue: o.total_revenue,
      low_stock: l.low_stock
    });
  } catch (err) {
    console.error('[STATS]', err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// ==========================
// 🕒 Recent Orders
// - Requires admin role
// - Returns most recent 10 orders with basic customer info and aggregated item counts
// ==========================
app.get('/admin/recent-orders', auth('admin'), async (req, res) => {
  try {
    const [orders] = await db.query(`
      SELECT 
        o.order_id,
        o.total_amount,
        o.created_at AS ordered_at,
        c.name AS customer_name
      FROM orders o
      LEFT JOIN customers c ON c.customer_id = o.customer_id
      ORDER BY ordered_at DESC
      LIMIT 10
    `);

    if (orders.length === 0) return res.json([]);

    const orderIds = orders.map(o => o.order_id);
    const [items] = await db.query(`
      SELECT order_id, COUNT(*) AS item_count 
      FROM order_items 
      WHERE order_id IN (?) 
      GROUP BY order_id
    `, [orderIds]);

    const itemMap = {};
    items.forEach(it => { itemMap[it.order_id] = it.item_count });

    const result = orders.map(o => ({
      ...o,
      item_count: itemMap[o.order_id] || 0
    }));

    res.json(result);
  } catch (err) {
    console.error('[RECENT ORDERS]', err);
    res.status(500).json({ error: 'Failed to fetch orders' });
  }
});

// ==========================
// 🧑‍💼 Admin Product CRUD
// - Create, update, delete products (admin only)
// ==========================
app.post('/admin/products', auth('admin'), async (req, res) => {
  try {
    const { name, category, price, stock } = req.body;
    await db.query('INSERT INTO products (name, category, price, stock_qty) VALUES (?, ?, ?, ?)', [name, category, price, stock]);
    res.json({ success: true });
  } catch (err) {
    console.error('[ADD PRODUCT]', err);
    res.status(500).json({ error: 'Failed to add product' });
  }
});

app.put('/admin/products/:id', auth('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, category, price, stock } = req.body;
    await db.query('UPDATE products SET name=?, category=?, price=?, stock_qty=? WHERE product_id=?', [name, category, price, stock, id]);
    res.json({ success: true });
  } catch (err) {
    console.error('[EDIT PRODUCT]', err);
    res.status(500).json({ error: 'Failed to edit product' });
  }
});

app.delete('/admin/products/:id', auth('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    await db.query('DELETE FROM products WHERE product_id=?', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('[DELETE PRODUCT]', err);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

// ==========================
// 📊 Admin Sales Chart
// - Requires admin role
// - Returns last 7 days of order totals aggregated by date
// ==========================
app.get('/admin/sales-chart', auth('admin'), async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        DATE(created_at) AS order_date, 
        SUM(total_amount) AS total_sales
      FROM orders
      WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
      GROUP BY order_date
      ORDER BY order_date ASC
    `);
    res.json(rows);
  } catch (err) {
    console.error('[SALES CHART]', err);
    res.status(500).json({ error: 'Failed to fetch sales chart data' });
  }
});

// ==========================
// 🖥 Start Server
// - Binds Express server to PORT (defaults to 5000)
// ==========================
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
