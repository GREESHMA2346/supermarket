// ===============================
// 📦 db.js — Database Connection
// - Loads env variables
// - Creates a MySQL connection pool using mysql2/promise
// - Immediately verifies a connection on startup for quick feedback
// - Exports the pool for reuse across the app
// - This is the ONLY place where a direct DB connection is established.
//   All routes in server.js import and use this pool.
// ===============================
const mysql = require('mysql2/promise');
require('dotenv').config();

// Create a reusable connection pool. Values fall back to local defaults
// so the app can boot in a simple dev environment without a .env file.
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'supermarket_ms',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// ✅ Test connection on startup (useful during development)
pool.getConnection()
  .then(() => console.log('✅ Database connected successfully'))
  .catch(err => console.error('❌ Database connection failed:', err));

// Export the pool so other modules can run queries via pool.query / getConnection
module.exports = pool;
