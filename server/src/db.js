import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');
const DB_PATH =
  process.env.MSP_DB_PATH ||
  (process.env.VERCEL ? '/tmp/msp.sqlite' : path.join(DATA_DIR, 'msp.sqlite'));

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);

// Enable WAL and foreign keys for concurrency & data integrity
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
`);

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS organisations (
      id TEXT PRIMARY KEY,
      legalName TEXT NOT NULL,
      displayName TEXT NOT NULL,
      businessType TEXT NOT NULL,
      gstin TEXT DEFAULT '',
      contactPerson TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      emailVerified INTEGER NOT NULL DEFAULT 0,
      phoneVerified INTEGER NOT NULL DEFAULT 0,
      address TEXT NOT NULL,
      industrialArea TEXT NOT NULL,
      pinCode TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      operatingHours TEXT DEFAULT 'Mon-Sat 09:00-18:00',
      verificationStatus TEXT NOT NULL DEFAULT 'Unverified',
      verificationScope TEXT DEFAULT '',
      verificationNotes TEXT DEFAULT '',
      verifiedAt TEXT,
      verifiedBy TEXT,
      capabilities TEXT NOT NULL DEFAULT '["buyer"]',
      accountStatus TEXT NOT NULL DEFAULT 'Active',
      avgResponseMinutes REAL DEFAULT NULL,
      totalResponses INTEGER NOT NULL DEFAULT 0,
      fulfilledCount INTEGER NOT NULL DEFAULT 0,
      staleThresholdDays INTEGER NOT NULL DEFAULT 7,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      passwordHash TEXT NOT NULL,
      accountStatus TEXT NOT NULL DEFAULT 'Active',
      roles TEXT NOT NULL DEFAULT '["buyer"]',
      organisationId TEXT NOT NULL,
      notificationPrefs TEXT NOT NULL DEFAULT '{"inApp":true,"email":true,"push":false,"urgentAlerts":true}',
      resetTokenHash TEXT,
      resetTokenExpiresAt TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (organisationId) REFERENCES organisations(id)
    );

    CREATE TABLE IF NOT EXISTS spare_part_listings (
      id TEXT PRIMARY KEY,
      supplierOrganisationId TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      manufacturer TEXT DEFAULT 'Unknown',
      partNumber TEXT DEFAULT 'Unknown',
      supplierSku TEXT DEFAULT '',
      crossReferences TEXT NOT NULL DEFAULT '[]',
      specifications TEXT NOT NULL DEFAULT '{}',
      compatibleMachines TEXT DEFAULT '',
      condition TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
      reservedQuantity INTEGER NOT NULL DEFAULT 0 CHECK (reservedQuantity >= 0),
      unit TEXT NOT NULL DEFAULT 'pcs',
      price REAL,
      priceBasis TEXT NOT NULL DEFAULT 'Fixed',
      taxesIncluded INTEGER NOT NULL DEFAULT 0,
      deliveryNotes TEXT DEFAULT '',
      warrantyTerms TEXT DEFAULT '',
      knownDefects TEXT DEFAULT '',
      repairHistory TEXT DEFAULT '',
      storageLimitations TEXT DEFAULT '',
      isSafetyCritical INTEGER NOT NULL DEFAULT 0,
      visibility TEXT NOT NULL DEFAULT 'Public',
      photos TEXT NOT NULL DEFAULT '[]',
      evidenceRefs TEXT NOT NULL DEFAULT '[]',
      stockConfirmedAt TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (supplierOrganisationId) REFERENCES organisations(id)
    );

    CREATE TABLE IF NOT EXISTS spare_part_requests (
      id TEXT PRIMARY KEY,
      buyerOrganisationId TEXT NOT NULL,
      createdByUserId TEXT NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      manufacturer TEXT DEFAULT '',
      partNumber TEXT DEFAULT '',
      machineModel TEXT DEFAULT '',
      specifications TEXT NOT NULL DEFAULT '{}',
      quantity INTEGER NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'pcs',
      urgency TEXT NOT NULL DEFAULT 'Normal',
      requiredBy TEXT,
      industrialArea TEXT NOT NULL,
      pinCode TEXT NOT NULL,
      notes TEXT DEFAULT '',
      attachments TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'Open',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (buyerOrganisationId) REFERENCES organisations(id),
      FOREIGN KEY (createdByUserId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS enquiries (
      id TEXT PRIMARY KEY,
      requestId TEXT,
      listingId TEXT NOT NULL,
      buyerOrganisationId TEXT NOT NULL,
      buyerUserId TEXT NOT NULL,
      supplierOrganisationId TEXT NOT NULL,
      requestedQuantity INTEGER NOT NULL,
      confirmedQuantity INTEGER,
      confirmedCondition TEXT,
      confirmedPrice REAL,
      confirmedPriceBasis TEXT,
      confirmedTerms TEXT DEFAULT '',
      urgency TEXT NOT NULL DEFAULT 'Normal',
      requiredBy TEXT,
      message TEXT NOT NULL,
      responseMessage TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Enquiry Sent',
      addressDisclosed INTEGER NOT NULL DEFAULT 0,
      respondedAt TEXT,
      firstResponseSeconds INTEGER,
      reminderSentAt TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (requestId) REFERENCES spare_part_requests(id),
      FOREIGN KEY (listingId) REFERENCES spare_part_listings(id),
      FOREIGN KEY (buyerOrganisationId) REFERENCES organisations(id),
      FOREIGN KEY (buyerUserId) REFERENCES users(id),
      FOREIGN KEY (supplierOrganisationId) REFERENCES organisations(id)
    );

    CREATE TABLE IF NOT EXISTS enquiry_messages (
      id TEXT PRIMARY KEY,
      enquiryId TEXT NOT NULL,
      senderUserId TEXT NOT NULL,
      senderOrganisationId TEXT NOT NULL,
      senderRole TEXT NOT NULL,
      body TEXT NOT NULL,
      messageType TEXT NOT NULL DEFAULT 'message',
      createdAt TEXT NOT NULL,
      FOREIGN KEY (enquiryId) REFERENCES enquiries(id),
      FOREIGN KEY (senderUserId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY,
      listingId TEXT NOT NULL,
      enquiryId TEXT NOT NULL,
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      expiresAt TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      cancelReason TEXT DEFAULT '',
      createdBy TEXT NOT NULL,
      releasedAt TEXT,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (listingId) REFERENCES spare_part_listings(id),
      FOREIGN KEY (enquiryId) REFERENCES enquiries(id)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      recipientUserId TEXT NOT NULL,
      recipientOrganisationId TEXT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      referenceType TEXT,
      referenceId TEXT,
      channel TEXT NOT NULL DEFAULT 'in_app',
      readAt TEXT,
      deliveryStatus TEXT NOT NULL DEFAULT 'Delivered',
      createdAt TEXT NOT NULL,
      FOREIGN KEY (recipientUserId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS evidence_documents (
      id TEXT PRIMARY KEY,
      ownerOrganisationId TEXT NOT NULL,
      listingId TEXT,
      requestId TEXT,
      documentType TEXT NOT NULL,
      fileName TEXT NOT NULL,
      mimeType TEXT DEFAULT 'application/pdf',
      storageRef TEXT NOT NULL,
      notes TEXT DEFAULT '',
      reviewStatus TEXT NOT NULL DEFAULT 'Pending',
      reviewNotes TEXT DEFAULT '',
      reviewedBy TEXT,
      reviewedAt TEXT,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (ownerOrganisationId) REFERENCES organisations(id)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id TEXT PRIMARY KEY,
      enquiryId TEXT NOT NULL UNIQUE,
      buyerOrganisationId TEXT NOT NULL,
      supplierOrganisationId TEXT NOT NULL,
      agreedQuantity INTEGER NOT NULL,
      agreedPrice REAL,
      agreedTerms TEXT DEFAULT '',
      fulfilmentStatus TEXT NOT NULL DEFAULT 'Reserved',
      pickupDispatchNotes TEXT DEFAULT '',
      completionEvidence TEXT DEFAULT '',
      completedAt TEXT,
      disputeStatus TEXT NOT NULL DEFAULT 'None',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      FOREIGN KEY (enquiryId) REFERENCES enquiries(id)
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id TEXT PRIMARY KEY,
      transactionId TEXT NOT NULL,
      enquiryId TEXT NOT NULL,
      listingId TEXT NOT NULL,
      buyerOrganisationId TEXT NOT NULL,
      supplierOrganisationId TEXT NOT NULL,
      createdByUserId TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      matchUsefulness INTEGER NOT NULL CHECK (matchUsefulness BETWEEN 1 AND 5),
      stockAccuracy INTEGER NOT NULL CHECK (stockAccuracy BETWEEN 1 AND 5),
      conditionAccuracy INTEGER NOT NULL CHECK (conditionAccuracy BETWEEN 1 AND 5),
      communicationScore INTEGER NOT NULL CHECK (communicationScore BETWEEN 1 AND 5),
      comment TEXT DEFAULT '',
      createdAt TEXT NOT NULL,
      FOREIGN KEY (transactionId) REFERENCES transactions(id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      reporterUserId TEXT NOT NULL,
      reporterOrganisationId TEXT NOT NULL,
      targetType TEXT NOT NULL,
      targetId TEXT NOT NULL,
      reason TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'Medium',
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      resolutionNotes TEXT DEFAULT '',
      resolvedBy TEXT,
      resolvedAt TEXT,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      actorUserId TEXT NOT NULL,
      actorName TEXT NOT NULL,
      actorOrganisationId TEXT,
      entityType TEXT NOT NULL,
      entityId TEXT NOT NULL,
      action TEXT NOT NULL,
      beforeSummary TEXT DEFAULT '{}',
      afterSummary TEXT DEFAULT '{}',
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY,
      ticketNumber TEXT NOT NULL UNIQUE,
      userId TEXT,
      organisationId TEXT,
      fullName TEXT NOT NULL,
      businessName TEXT DEFAULT '',
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      adminNotes TEXT DEFAULT '',
      assignedTo TEXT DEFAULT '',
      resolvedAt TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_listings_supplier ON spare_part_listings(supplierOrganisationId);
    CREATE INDEX IF NOT EXISTS idx_listings_category ON spare_part_listings(category);
    CREATE INDEX IF NOT EXISTS idx_listings_partNumber ON spare_part_listings(partNumber);
    CREATE INDEX IF NOT EXISTS idx_requests_buyer ON spare_part_requests(buyerOrganisationId);
    CREATE INDEX IF NOT EXISTS idx_enquiries_buyer ON enquiries(buyerOrganisationId);
    CREATE INDEX IF NOT EXISTS idx_enquiries_supplier ON enquiries(supplierOrganisationId);
    CREATE INDEX IF NOT EXISTS idx_enquiries_listing ON enquiries(listingId);
    CREATE INDEX IF NOT EXISTS idx_reservations_status_exp ON reservations(status, expiresAt);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(recipientUserId, readAt);
    CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entityType, entityId);
    CREATE INDEX IF NOT EXISTS idx_support_status ON support_tickets(status, createdAt);
  `);

  // Safe idempotent column migrations for existing pilot databases
  const ensureColumn = (table, column, definition) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all();
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  ensureColumn(
    'organisations',
    'contactSettings',
    `TEXT NOT NULL DEFAULT '{"allowCall":false,"allowEmail":false,"allowWhatsApp":false,"whatsappNumber":"","revealContactBeforeAcceptance":false,"approveDirectionsBeforeAcceptance":false,"approvedDestinationAddress":""}'`
  );
  ensureColumn('enquiries', 'fulfilmentOption', `TEXT DEFAULT ''`);
  ensureColumn('transactions', 'fulfilmentOption', `TEXT DEFAULT ''`);
}

export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure if already rolled back
    }
    throw err;
  }
}

export function parseJson(str, fallback) {
  if (str === null || str === undefined || str === '') return fallback;
  if (typeof str !== 'string') return str;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

initSchema();
