// seed_admin_staff.js
// One-time seeder for Admin & Staff with bcrypt passwords.
// - Ensures required tables exist (admins, staff, customers)
// - Upserts a default admin and a default staff user if missing
// - Prints helpful logs and exits when finished

require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./db');

async function ensureTables() {
  // Create admins table if it doesn't already exist
  await db.query(`
    CREATE TABLE IF NOT EXISTS admins (
      admin_id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(120) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create staff table if it doesn't already exist
  await db.query(`
    CREATE TABLE IF NOT EXISTS staff (
      staff_id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(120) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Create customers table if it doesn't already exist (helps local testing)
  await db.query(`
    CREATE TABLE IF NOT EXISTS customers (
      customer_id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(120) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function upsertAdmin(email, name, plain) {
  // If an admin with the email exists, skip insert
  const [[found]] = await db.query('SELECT admin_id FROM admins WHERE email=?', [email]);
  if (found) {
    console.log(`ℹ️ Admin already exists: ${email}`);
    return;
  }
  // Hash the plain password and insert
  const hash = await bcrypt.hash(plain, 10);
  await db.query(
    'INSERT INTO admins (name, email, password_hash) VALUES (?, ?, ?)',
    [name, email, hash]
  );
  console.log(`✨ Admin created: ${email} / ${plain}`);
}

async function upsertStaff(email, name, plain) {
  // If a staff with the email exists, skip insert
  const [[found]] = await db.query('SELECT staff_id FROM staff WHERE email=?', [email]);
  if (found) {
    console.log(`ℹ️ Staff already exists: ${email}`);
    return;
  }
  // Hash the plain password and insert
  const hash = await bcrypt.hash(plain, 10);
  await db.query(
    'INSERT INTO staff (name, email, password_hash) VALUES (?, ?, ?)',
    [name, email, hash]
  );
  console.log(`✨ Staff created: ${email} / ${plain}`);
}

(async () => {
  try {
    console.log('🔌 Connecting to DB:', process.env.DB_NAME || '(default)');

    // Ensure the required tables exist before upserts
    await ensureTables();

    // Default credentials (change for your environment if needed)
    await upsertAdmin('admin@example.com', 'Super Admin', 'admin123');
    await upsertStaff('cashier@example.com', 'Cashier 1', 'cashier123');

    console.log('✅ Seeding finished.');
  } catch (e) {
    console.error('❌ Seeding error:', e.message);
  } finally {
    // Ensure DB pool is closed before exiting the process
    try { await db.end?.(); } catch {}
    process.exit(0);
  }
})();
