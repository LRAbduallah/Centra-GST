const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

let db = null;

function initDatabase(dbPath) {
  // Ensure directory exists
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  // Database migration version check
  const currentVersion = db.pragma('user_version', { simple: true });
  
  const migrations = [
    // Version 1: Initial schema setup
    `
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS catalog (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      updated_at INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      created_at INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_catalog_profile_id ON catalog(profile_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_profile_id ON invoices(profile_id);
    `,
    // Version 2: Customers and Orders tables
    `
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      mobile TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at INTEGER DEFAULT (unixepoch()),
      updated_at INTEGER DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_customers_profile_mobile ON customers(profile_id, mobile);

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      customer_id TEXT,
      invoice_id TEXT,
      order_type TEXT NOT NULL,
      data TEXT NOT NULL,
      created_at INTEGER DEFAULT (unixepoch())
    );
    CREATE INDEX IF NOT EXISTS idx_orders_profile_id ON orders(profile_id);
    CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_type ON orders(order_type);
    `
  ];

  for (let i = currentVersion; i < migrations.length; i++) {
    db.transaction(() => {
      db.exec(migrations[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
    console.log(`Database migrated to version ${i + 1}`);
  }
}

function getProfiles() {
  const rows = db.prepare('SELECT data FROM profiles').all();
  return rows.map(r => JSON.parse(r.data));
}

function upsertProfile(id, data) {
  db.prepare(`
    INSERT INTO profiles (id, data, updated_at)
    VALUES (?, ?, unixepoch())
    ON CONFLICT(id) DO UPDATE SET
      data = excluded.data,
      updated_at = excluded.updated_at
  `).run(id, JSON.stringify(data));
}

function deleteProfile(id) {
  db.prepare('DELETE FROM profiles WHERE id = ?').run(id);
}

function getCatalog(profileId) {
  const rows = db.prepare('SELECT data FROM catalog WHERE profile_id = ?').all(profileId);
  return rows.map(r => JSON.parse(r.data));
}

function upsertCatalogItem(id, profileId, data) {
  db.prepare('INSERT OR REPLACE INTO catalog (id, profile_id, data, updated_at) VALUES (?, ?, ?, unixepoch())')
    .run(id, profileId, JSON.stringify(data));
}

function deleteCatalogItem(id) {
  db.prepare('DELETE FROM catalog WHERE id = ?').run(id);
}

function getInvoices(profileId) {
  if (profileId && profileId !== 'all') {
    const rows = db.prepare('SELECT data FROM invoices WHERE profile_id = ? ORDER BY created_at DESC').all(profileId);
    return rows.map(r => JSON.parse(r.data));
  } else {
    const rows = db.prepare('SELECT data FROM invoices ORDER BY created_at DESC').all();
    return rows.map(r => JSON.parse(r.data));
  }
}

function upsertInvoice(id, profileId, data) {
  const epoch = Math.floor((data.generatedAt || Date.now()) / 1000);
  db.prepare('INSERT OR REPLACE INTO invoices (id, profile_id, data, created_at) VALUES (?, ?, ?, ?)')
    .run(id, profileId, JSON.stringify(data), epoch);
}

function deleteInvoice(id) {
  db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
}

function getCustomers(profileId) {
  if (profileId && profileId !== 'all') {
    const rows = db.prepare('SELECT data FROM customers WHERE profile_id = ? ORDER BY updated_at DESC').all(profileId);
    return rows.map(r => JSON.parse(r.data));
  } else {
    const rows = db.prepare('SELECT data FROM customers ORDER BY updated_at DESC').all();
    return rows.map(r => JSON.parse(r.data));
  }
}

function upsertCustomer(id, profileId, data) {
  const mobile = data.mobile || '';
  db.prepare(`
    INSERT INTO customers (id, profile_id, mobile, data, updated_at)
    VALUES (?, ?, ?, ?, unixepoch())
    ON CONFLICT(id) DO UPDATE SET
      mobile = excluded.mobile,
      data = excluded.data,
      updated_at = excluded.updated_at
  `).run(id, profileId, mobile, JSON.stringify(data));
}

function deleteCustomer(id) {
  db.prepare('DELETE FROM customers WHERE id = ?').run(id);
}

function getOrders(profileId) {
  if (profileId && profileId !== 'all') {
    const rows = db.prepare('SELECT data FROM orders WHERE profile_id = ? ORDER BY created_at DESC').all(profileId);
    return rows.map(r => JSON.parse(r.data));
  } else {
    const rows = db.prepare('SELECT data FROM orders ORDER BY created_at DESC').all();
    return rows.map(r => JSON.parse(r.data));
  }
}

function upsertOrder(id, profileId, data) {
  const epoch = Math.floor((data.createdAt || Date.now()) / 1000);
  const customerId = data.customerId || null;
  const invoiceId = data.invoiceId || null;
  const orderType = data.orderType || 'recurring';
  db.prepare('INSERT OR REPLACE INTO orders (id, profile_id, customer_id, invoice_id, order_type, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(id, profileId, customerId, invoiceId, orderType, JSON.stringify(data), epoch);
}

function deleteOrder(id) {
  db.prepare('DELETE FROM orders WHERE id = ?').run(id);
}

function getSetting(key) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? JSON.parse(row.value) : null;
}

function setSetting(key, value) {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
    .run(key, JSON.stringify(value));
}

function closeDatabase() {
  if (db) {
    try {
      db.close();
      console.log('SQLite database closed successfully.');
    } catch (err) {
      console.error('Error closing SQLite database:', err);
    }
    db = null;
  }
}

module.exports = {
  initDatabase,
  closeDatabase,
  getProfiles,
  upsertProfile,
  deleteProfile,
  getCatalog,
  upsertCatalogItem,
  deleteCatalogItem,
  getInvoices,
  upsertInvoice,
  deleteInvoice,
  getCustomers,
  upsertCustomer,
  deleteCustomer,
  getOrders,
  upsertOrder,
  deleteOrder,
  getSetting,
  setSetting
};
