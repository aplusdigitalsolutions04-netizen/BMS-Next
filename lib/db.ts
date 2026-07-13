import mysql from 'mysql2/promise'

function parseDbUrl(url: string) {
  const u = new URL(url)
  return {
    host: u.hostname,
    port: parseInt(u.port) || 3306,
    user: u.username,
    password: decodeURIComponent(u.password),
    database: u.pathname.slice(1),
  }
}

const pool = mysql.createPool({
  ...parseDbUrl(process.env.DATABASE_URL!),
  waitForConnections: true,
  connectionLimit: 10,
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function query<T = unknown>(sql: string, params?: any[]): Promise<T[]> {
  const [rows] = await pool.execute(sql, params)
  return rows as T[]
}

// Runs a series of statements on a single connection inside a transaction, rolling back
// on any error so a partial failure (e.g. mid-way through a delete-then-reinsert) can't
// leave the database with data deleted but not replaced.
export async function withTransaction<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  fn: (exec: (sql: string, params?: any[]) => Promise<void>) => Promise<T>
): Promise<T> {
  const connection = await pool.getConnection()
  try {
    await connection.beginTransaction()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const exec = async (sql: string, params?: any[]) => {
      await connection.execute(sql, params)
    }
    const result = await fn(exec)
    await connection.commit()
    return result
  } catch (e) {
    await connection.rollback()
    throw e
  } finally {
    connection.release()
  }
}

// Create new tables that don't exist yet (idempotent -- safe to run on every boot)
async function ensureTables() {
  const tables = [
    // Spreadsheet workbooks (FortuneSheet) -- one row per workbook, whole grid stored as JSON.
    `CREATE TABLE IF NOT EXISTS \`advanced_sheet\` (
      id VARCHAR(255) PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      createdBy VARCHAR(255),
      isDeleted TINYINT(1) DEFAULT 0,
      createdOn DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedOn DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS \`advanced_sheet_tabs\` (
      id VARCHAR(255) PRIMARY KEY,
      workbook_id VARCHAR(255) NOT NULL,
      sheet_index VARCHAR(255) NOT NULL,
      tab_name VARCHAR(255) NOT NULL,
      config JSON NOT NULL,
      INDEX idx_workbook (workbook_id)
    )`,
    `CREATE TABLE IF NOT EXISTS \`advanced_sheet_cells\` (
      id VARCHAR(255) PRIMARY KEY,
      workbook_id VARCHAR(255) NOT NULL,
      sheet_index VARCHAR(255) NOT NULL,
      row_index INT NOT NULL,
      col_index INT NOT NULL,
      cell_data JSON NOT NULL,
      INDEX idx_workbook (workbook_id),
      INDEX idx_sheet (workbook_id, sheet_index)
    )`,
    // Direct Link entries -- quick product listings with pricing/availability info
    `CREATE TABLE IF NOT EXISTS \`direct_link\` (
      id VARCHAR(255) PRIMARY KEY,
      entryDate DATE NOT NULL,
      productName VARCHAR(255) NOT NULL,
      link TEXT,
      catalogId VARCHAR(255),
      itemCategoryCode VARCHAR(255),
      maxAvailableQty INT,
      minConsigneeQty INT,
      mrp DECIMAL(12,2),
      offerPrice DECIMAL(12,2),
      firm VARCHAR(255),
      firmId VARCHAR(255),
      sellerLocation VARCHAR(255),
      taggedLocations TEXT,
      client VARCHAR(255),
      clientCode VARCHAR(255),
      cartingStatus TINYINT(1) DEFAULT 0,
      cartingDate DATE,
      orderStatus VARCHAR(20) DEFAULT 'PENDING',
      createdBy VARCHAR(255),
      isDeleted TINYINT(1) DEFAULT 0,
      createdOn DATETIME DEFAULT CURRENT_TIMESTAMP,
      updatedOn DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`
  ];

  for (const stmt of tables) {
    try {
      await pool.execute(stmt);
    } catch (e: any) {
      console.error('Error creating table:', e.message);
    }
  }
}

// Auto-generate missing columns when the project runs
async function ensureColumns() {
  const alters = [
    // Previous fixes
    'ALTER TABLE `user` ADD COLUMN isDeleted TINYINT(1) DEFAULT 0',
    'ALTER TABLE `notification` ADD COLUMN isDeleted TINYINT(1) DEFAULT 0',
    'ALTER TABLE `template` ADD COLUMN isDeleted TINYINT(1) DEFAULT 0',
    // Master data fixes
    'ALTER TABLE `masterdata` ADD COLUMN isDeleted TINYINT(1) DEFAULT 0',
    'ALTER TABLE `mastergroup` ADD COLUMN isDeleted TINYINT(1) DEFAULT 0',
    // Bid document fixes
    'ALTER TABLE `biddocument` ADD COLUMN isDeleted TINYINT(1) DEFAULT 0',
    'ALTER TABLE `biddocument` ADD COLUMN categoryCode VARCHAR(255)',
    // Persist the regex-cleaned "Buyer Added Bid Specific Terms & Conditions" text (footer/disclaimer/page-number stripped)
    // so document generation from the Saved Bids tab uses the same clean source as generating right after analysis.
    'ALTER TABLE `biddocument` ADD COLUMN buyerTerms TEXT',
    // Document & DocumentMeta fixes
    'ALTER TABLE `document` ADD COLUMN bidDocumentId VARCHAR(255)',
    // Documents uploaded against a bid (via Bid Documents tab) have no firmId -- make it nullable
    'ALTER TABLE `document` MODIFY COLUMN firmId VARCHAR(255) NULL',
    'ALTER TABLE `documentmeta` ADD COLUMN approvalStatus VARCHAR(50) DEFAULT "PENDING"',
    'ALTER TABLE `documentmeta` ADD COLUMN approvedBy VARCHAR(255)',
    'ALTER TABLE `documentmeta` ADD COLUMN approvedOn DATETIME',
    'ALTER TABLE `documentmeta` ADD COLUMN approvalNote TEXT',
    // Tracks whether the "removing in 1 hour" reminder has already been sent for a pending
    // bid-linked document, so the approval-check cron doesn't email the same reminder twice.
    'ALTER TABLE `documentmeta` ADD COLUMN approvalReminderSent TINYINT(1) DEFAULT 0',
    // Direct Link step-2 fields (carting/order status)
    'ALTER TABLE `direct_link` ADD COLUMN cartingStatus TINYINT(1) DEFAULT 0',
    'ALTER TABLE `direct_link` ADD COLUMN cartingDate DATE',
    "ALTER TABLE `direct_link` ADD COLUMN orderStatus VARCHAR(20) DEFAULT 'PENDING'",
    // Direct Link firm/client become dropdowns backed by real data -- these reference
    // the firm table and the new CLIENT masterdata group. The old firm/client text
    // columns stay so pre-existing rows keep displaying correctly.
    'ALTER TABLE `direct_link` ADD COLUMN firmId VARCHAR(255)',
    'ALTER TABLE `direct_link` ADD COLUMN clientCode VARCHAR(255)',
    // Which location(s) this Direct Link product/offer applies to -- stored as a
    // JSON array of LOCATION masterdata codes, so one entry can be tagged for many places.
    'ALTER TABLE `direct_link` ADD COLUMN taggedLocations TEXT',
    'ALTER TABLE `direct_link` ADD COLUMN catalogId VARCHAR(255)',
  ];

  for (const query of alters) {
    try {
      await pool.execute(query);
      console.log(`Successfully executed: ${query}`);
    } catch (e: any) {
      if (e.code !== 'ER_DUP_FIELDNAME') {
        console.error(`Error executing auto-generate query (${query}):`, e.message);
      }
    }
  }
}

// Seed the master-data groups used by Direct Link (item category + client), so the
// generic /api/master/[groupCode] endpoints work for them out of the box.
async function ensureSeedData() {
  const groups: [string, string, string][] = [
    ['ITEM_CATEGORY', 'ITEM CATEGORY', 'Categories for Direct Link product entries'],
    ['CLIENT', 'CLIENT', 'Clients for Direct Link product entries'],
    ['LOCATION', 'LOCATION', 'Locations a Direct Link entry can be tagged for'],
  ];
  for (const [code, name, description] of groups) {
    try {
      await pool.execute(
        `INSERT IGNORE INTO mastergroup (code, name, description, isActive) VALUES (?, ?, ?, 1)`,
        [code, name, description]
      );
    } catch (e: any) {
      console.error(`Error seeding ${code} group:`, e.message);
    }
  }
}

// Run this once when the DB pool is created
ensureTables().then(() => ensureColumns()).then(() => ensureSeedData());

export default pool
