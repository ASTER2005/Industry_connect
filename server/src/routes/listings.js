import crypto from 'node:crypto';
import express from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { db, parseJson, withTransaction } from '../db.js';
import {
  PART_CATEGORIES,
  PART_CONDITIONS,
  PART_UNITS,
  PRICE_BASES,
} from '../constants.js';
import { optionalAuth, requireAuth, hasSupplierRole, buildSupplierDisclosure } from '../utils/auth.js';
import {
  isListingStockStale,
  resolvePinCoordinates,
  scoreListingMatch,
} from '../utils/matching.js';
import { recordAuditEvent } from '../utils/audit.js';
import { notifyOrganisationUsers } from '../utils/notifications.js';
import { expireOverdueReservations } from '../utils/reservations.js';

const router = express.Router();
const uploadMem = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function formatListingRow(row, orgRow, evidenceRows = [], { includeExactAddress = false } = {}) {
  const specs = parseJson(row.specifications, {});
  const crossRefs = parseJson(row.crossReferences, []);
  const photos = parseJson(row.photos, []);
  const evidenceRefs = parseJson(row.evidenceRefs, []);
  const manufacturer = row.manufacturer?.trim() || 'Unknown';
  const partNumber = row.partNumber?.trim() || 'Unknown';
  const isUnknownManufacturer = manufacturer.toLowerCase() === 'unknown';
  const isUnknownPartNumber = partNumber.toLowerCase() === 'unknown';
  const isStale = isListingStockStale(row, orgRow);
  const availableQuantity = Math.max(0, (row.quantity || 0) - (row.reservedQuantity || 0));
  const disclosure = orgRow ? buildSupplierDisclosure(orgRow, { includeExactAddress }) : { optionalContactChannels: null, locationDirections: null };

  const approvedDocs = evidenceRows.filter((d) => d.reviewStatus === 'Approved').length;
  const totalDocs = evidenceRows.length;
  const evidenceStatus =
    approvedDocs > 0
      ? 'Evidence Reviewed'
      : totalDocs > 0 || evidenceRefs.length > 0
      ? 'Evidence Uploaded'
      : 'Not Provided';

  return {
    id: row.id,
    supplierOrganisationId: row.supplierOrganisationId,
    title: row.title,
    category: row.category,
    manufacturer,
    partNumber,
    isUnknownManufacturer,
    isUnknownPartNumber,
    supplierSku: row.supplierSku || '',
    crossReferences: crossRefs,
    specifications: specs,
    compatibleMachines: row.compatibleMachines || '',
    condition: row.condition,
    quantity: row.quantity,
    reservedQuantity: row.reservedQuantity,
    availableQuantity,
    unit: row.unit,
    price: row.price,
    priceBasis: row.priceBasis,
    taxesIncluded: Boolean(row.taxesIncluded),
    deliveryNotes: row.deliveryNotes || '',
    warrantyTerms: row.warrantyTerms || '',
    knownDefects: row.knownDefects || '',
    repairHistory: row.repairHistory || '',
    storageLimitations: row.storageLimitations || '',
    isSafetyCritical: Boolean(row.isSafetyCritical),
    visibility: row.visibility,
    photos,
    evidenceRefs,
    evidenceDocuments: evidenceRows,
    evidenceStatus,
    stockConfirmedAt: row.stockConfirmedAt,
    isStale,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    supplier: orgRow
      ? {
          id: orgRow.id,
          displayName: orgRow.displayName,
          businessType: orgRow.businessType,
          industrialArea: orgRow.industrialArea,
          pinCode: orgRow.pinCode,
          operatingHours: orgRow.operatingHours,
          verificationStatus: orgRow.verificationStatus,
          verificationScope: orgRow.verificationScope,
          verifiedAt: orgRow.verifiedAt,
          avgResponseMinutes: orgRow.avgResponseMinutes,
          fulfilledCount: orgRow.fulfilledCount,
          latitude: orgRow.latitude,
          longitude: orgRow.longitude,
          optionalContactChannels: disclosure.optionalContactChannels,
          locationDirections: disclosure.locationDirections,
        }
      : null,
  };
}

// Re-evaluate open requests whenever a listing is added or stock is updated (Section 9)
export function alertMatchingOpenRequests(listing, org) {
  if (listing.status !== 'Active' || listing.quantity - listing.reservedQuantity <= 0) return 0;

  const openRequests = db
    .prepare("SELECT * FROM spare_part_requests WHERE status IN ('Open', 'Matched')")
    .all();

  let alerted = 0;
  for (const reqRow of openRequests) {
    if (reqRow.buyerOrganisationId === listing.supplierOrganisationId) continue;
    const reqSpecs = parseJson(reqRow.specifications, {});
    const match = scoreListingMatch(
      {
        ...listing,
        supplierLatitude: org.latitude,
        supplierLongitude: org.longitude,
        supplierVerificationStatus: org.verificationStatus,
        supplierAvgResponseMinutes: org.avgResponseMinutes,
        isStale: false,
      },
      {
        q: reqRow.title,
        partNumber: reqRow.partNumber,
        manufacturer: reqRow.manufacturer,
        machineModel: reqRow.machineModel,
        category: reqRow.category,
        specs: reqSpecs,
      }
    );

    if (match.matchedQuery && (match.matchKind === 'Exact Identifier Match' || match.score >= 45)) {
      notifyOrganisationUsers(reqRow.buyerOrganisationId, {
        type: 'request_listing_match',
        title: `${match.matchKind}: "${listing.title}"`,
        body: `A ${org.industrialArea} supplier listed/updated "${listing.title}" (${listing.availableQuantity || listing.quantity - listing.reservedQuantity} ${listing.unit} available). Verify technical suitability before ordering.`,
        referenceType: 'Listing',
        referenceId: listing.id,
        isUrgent: reqRow.urgency === 'Urgent',
      });
      alerted++;
    }
  }
  return alerted;
}

// Public & authenticated search endpoint (FR-06, FR-07, Section 7)
router.get('/listings', optionalAuth, (req, res) => {
  expireOverdueReservations();

  const {
    q = '',
    partNumber = '',
    manufacturer = '',
    machineModel = '',
    category = '',
    condition = '',
    availableOnly = 'false',
    pinCode = '',
    maxDistanceKm = '',
    supplierType = '',
    priceBasis = '',
    verifiedOnly = 'false',
    sortBy = 'relevance',
    specs = '',
  } = req.query;

  const parsedSpecs = specs ? parseJson(specs, {}) : {};

  let buyerCoords = null;
  if (pinCode) {
    buyerCoords = resolvePinCoordinates(pinCode);
  } else if (req.auth?.organisation?.latitude && req.auth?.organisation?.longitude) {
    buyerCoords = {
      lat: req.auth.organisation.latitude,
      lng: req.auth.organisation.longitude,
    };
  } else {
    buyerCoords = resolvePinCoordinates('560058');
  }

  const rows = db
    .prepare(`
      SELECT l.*, o.id AS orgId, o.displayName AS orgDisplayName, o.businessType AS orgBusinessType,
             o.industrialArea AS orgIndustrialArea, o.pinCode AS orgPinCode, o.operatingHours AS orgOperatingHours,
             o.verificationStatus AS orgVerificationStatus, o.verificationScope AS orgVerificationScope,
             o.verifiedAt AS orgVerifiedAt, o.avgResponseMinutes AS orgAvgResponseMinutes,
             o.fulfilledCount AS orgFulfilledCount, o.latitude AS orgLatitude, o.longitude AS orgLongitude,
             o.staleThresholdDays AS orgStaleThresholdDays, o.accountStatus AS orgAccountStatus,
             o.address AS orgAddress, o.email AS orgEmail, o.phone AS orgPhone,
             o.emailVerified AS orgEmailVerified, o.phoneVerified AS orgPhoneVerified,
             o.contactSettings AS orgContactSettings
      FROM spare_part_listings l
      JOIN organisations o ON o.id = l.supplierOrganisationId
      WHERE l.status IN ('Active', 'Needs Reconfirmation')
        AND l.visibility = 'Public'
        AND o.accountStatus = 'Active'
    `)
    .all();

  const allEvidence = db.prepare('SELECT * FROM evidence_documents WHERE listingId IS NOT NULL').all();
  const evidenceByListing = new Map();
  for (const ev of allEvidence) {
    if (!evidenceByListing.has(ev.listingId)) evidenceByListing.set(ev.listingId, []);
    evidenceByListing.get(ev.listingId).push(ev);
  }

  let results = [];
  for (const row of rows) {
    const orgRow = {
      id: row.orgId,
      displayName: row.orgDisplayName,
      businessType: row.orgBusinessType,
      industrialArea: row.orgIndustrialArea,
      pinCode: row.orgPinCode,
      operatingHours: row.orgOperatingHours,
      verificationStatus: row.orgVerificationStatus,
      verificationScope: row.orgVerificationScope,
      verifiedAt: row.orgVerifiedAt,
      avgResponseMinutes: row.orgAvgResponseMinutes,
      fulfilledCount: row.orgFulfilledCount,
      latitude: row.orgLatitude,
      longitude: row.orgLongitude,
      staleThresholdDays: row.orgStaleThresholdDays,
      address: row.orgAddress,
      email: row.orgEmail,
      phone: row.orgPhone,
      emailVerified: row.orgEmailVerified,
      phoneVerified: row.orgPhoneVerified,
      contactSettings: row.orgContactSettings,
    };

    if (category && row.category !== category) continue;
    if (condition && row.condition !== condition) continue;
    if (supplierType && orgRow.businessType !== supplierType) continue;
    if (priceBasis && row.priceBasis !== priceBasis) continue;
    if (verifiedOnly === 'true' && orgRow.verificationStatus !== 'Verified') continue;

    const formatted = formatListingRow(row, orgRow, evidenceByListing.get(row.id) || []);
    if (availableOnly === 'true' && formatted.availableQuantity <= 0) continue;

    const matchInfo = scoreListingMatch(
      {
        ...formatted,
        supplierLatitude: orgRow.latitude,
        supplierLongitude: orgRow.longitude,
        supplierVerificationStatus: orgRow.verificationStatus,
        supplierAvgResponseMinutes: orgRow.avgResponseMinutes,
      },
      { q, partNumber, manufacturer, machineModel, category, specs: parsedSpecs },
      buyerCoords
    );

    if (!matchInfo.matchedQuery) {
      continue;
    }

    if (maxDistanceKm && matchInfo.distanceKm !== null && matchInfo.distanceKm > Number(maxDistanceKm)) {
      continue;
    }

    results.push({
      ...formatted,
      matchKind: matchInfo.matchKind,
      matchConfidence: matchInfo.matchConfidence,
      matchReasons: matchInfo.matchReasons,
      matchScore: matchInfo.score,
      distanceKm: matchInfo.distanceKm,
    });
  }

  results.sort((a, b) => {
    if (sortBy === 'nearest') {
      return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
    }
    if (sortBy === 'availability') {
      return b.availableQuantity - a.availableQuantity;
    }
    if (sortBy === 'responseSpeed') {
      return (a.supplier?.avgResponseMinutes ?? 9999) - (b.supplier?.avgResponseMinutes ?? 9999);
    }
    if (sortBy === 'stockFreshness') {
      return Date.parse(b.stockConfirmedAt) - Date.parse(a.stockConfirmedAt);
    }
    return b.matchScore - a.matchScore || (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
  });

  res.json({
    total: results.length,
    buyerReferencePin: pinCode || req.auth?.organisation?.pinCode || '560058',
    listings: results,
  });
});

// Supplier's own inventory
router.get('/listings/mine', requireAuth, (req, res) => {
  expireOverdueReservations();
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(req.auth.organisation.id);
  const rows = db
    .prepare('SELECT * FROM spare_part_listings WHERE supplierOrganisationId = ? ORDER BY updatedAt DESC')
    .all(org.id);

  const evidenceRows = db
    .prepare('SELECT * FROM evidence_documents WHERE ownerOrganisationId = ? AND listingId IS NOT NULL')
    .all(org.id);
  const evMap = new Map();
  for (const ev of evidenceRows) {
    if (!evMap.has(ev.listingId)) evMap.set(ev.listingId, []);
    evMap.get(ev.listingId).push(ev);
  }

  const listings = rows.map((r) => formatListingRow(r, org, evMap.get(r.id) || []));
  res.json({ listings });
});

// Download CSV or XLSX spreadsheet template (FR-05)
router.get('/listings/import/template', (req, res) => {
  const format = String(req.query.format || 'csv').toLowerCase();
  const sampleRows = [
    {
      title: 'Deep Groove Ball Bearing 6205-2RS',
      category: 'Bearings',
      manufacturer: 'SKF',
      partNumber: '6205-2RSH',
      supplierSku: 'KB-6205-SKF',
      crossReferences: '6205-2RS, 6205DDU',
      condition: 'New',
      quantity: 24,
      unit: 'pcs',
      price: 420,
      priceBasis: 'Fixed',
      taxesIncluded: 'No',
      compatibleMachines: 'Kirloskar Pump KDS-5, Siemens 1LE0 Motor',
      specifications: '{"boreMm":"25","outerDiameterMm":"52","widthMm":"15","sealType":"2RS Rubber"}',
      warrantyTerms: '6 months against manufacturing defects',
      knownDefects: '',
      repairHistory: '',
      storageLimitations: 'Keep in sealed anti-corrosion wrap',
      isSafetyCritical: 'No',
      visibility: 'Public',
    },
    {
      title: 'Surplus Proximity Sensor M12 PNP',
      category: 'Sensors & Switches',
      manufacturer: 'Omron',
      partNumber: 'E2B-M12KS04-WP-B1',
      supplierSku: 'SUR-OMR-12',
      crossReferences: '',
      condition: 'Surplus/Unused',
      quantity: 6,
      unit: 'pcs',
      price: 1150,
      priceBasis: 'Negotiable',
      taxesIncluded: 'No',
      compatibleMachines: 'CNC Lathe Mazak / Fanuc feeder',
      specifications: '{"sensingRangeMm":"4","outputType":"PNP NO","supplyVoltage":"12-24VDC","threadSize":"M12"}',
      warrantyTerms: 'Testing on pickup',
      knownDefects: 'Outer carton opened, unit unused',
      repairHistory: '',
      storageLimitations: '',
      isSafetyCritical: 'No',
      visibility: 'Public',
    },
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'InventoryTemplate');

  if (format === 'xlsx') {
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="spare_parts_template.xlsx"');
    return res.send(buf);
  }

  const csv = XLSX.utils.sheet_to_csv(ws);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="spare_parts_template.csv"');
  return res.send(csv);
});

function validateImportRow(raw, idx) {
  const title = String(raw.title || raw['Part Name'] || raw['part_name'] || '').trim();
  const category = String(raw.category || raw['Category'] || '').trim();
  const manufacturer = String(raw.manufacturer || raw['Manufacturer'] || '').trim() || 'Unknown';
  const partNumber = String(raw.partNumber || raw['Part Number'] || raw['part_number'] || '').trim() || 'Unknown';
  const supplierSku = String(raw.supplierSku || raw['Supplier SKU'] || '').trim();
  const condition = String(raw.condition || raw['Condition'] || 'Unknown').trim();
  const quantityNum = Number(raw.quantity ?? raw['Quantity']);
  const unit = String(raw.unit || raw['Unit'] || 'pcs').trim() || 'pcs';
  const priceRaw = raw.price ?? raw['Price'];
  const price = priceRaw !== '' && priceRaw !== undefined && priceRaw !== null ? Number(priceRaw) : null;
  const priceBasis = String(raw.priceBasis || raw['Price Basis'] || (price === null ? 'Quote on request' : 'Fixed')).trim();
  const taxesRaw = String(raw.taxesIncluded ?? raw['Taxes Included'] ?? 'No').trim().toLowerCase();
  const taxesIncluded = ['yes', 'true', '1'].includes(taxesRaw);
  const safetyRaw = String(raw.isSafetyCritical ?? raw['Safety Critical'] ?? 'No').trim().toLowerCase();
  const isSafetyCritical = ['yes', 'true', '1'].includes(safetyRaw);
  const visibility = String(raw.visibility || 'Public').trim() === 'Request-Only' ? 'Request-Only' : 'Public';

  const crossRefRaw = raw.crossReferences || '';
  const crossReferences = Array.isArray(crossRefRaw)
    ? crossRefRaw
    : String(crossRefRaw)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  let specifications = {};
  if (raw.specifications) {
    if (typeof raw.specifications === 'object') specifications = raw.specifications;
    else {
      try {
        specifications = JSON.parse(String(raw.specifications));
      } catch {
        specifications = { notes: String(raw.specifications) };
      }
    }
  }

  const errors = [];
  const warnings = [];

  if (!title) errors.push('Missing part title/name');
  if (!PART_CATEGORIES.includes(category)) {
    errors.push(`Invalid category "${category || '(empty)'}". Expected one of: ${PART_CATEGORIES.join(', ')}`);
  }
  if (!PART_CONDITIONS.includes(condition)) {
    errors.push(`Invalid condition "${condition}". Expected one of: ${PART_CONDITIONS.join(', ')}`);
  }
  if (!Number.isFinite(quantityNum) || quantityNum < 0 || !Number.isInteger(quantityNum)) {
    errors.push('Quantity must be a non-negative integer');
  }
  if (!PART_UNITS.includes(unit)) {
    errors.push(`Invalid unit "${unit}". Expected: ${PART_UNITS.join(', ')}`);
  }
  if (!PRICE_BASES.includes(priceBasis)) {
    errors.push(`Invalid price basis "${priceBasis}". Expected: ${PRICE_BASES.join(', ')}`);
  }
  if (price !== null && (!Number.isFinite(price) || price < 0)) {
    errors.push('Price must be a valid non-negative number');
  }
  if (manufacturer === 'Unknown') warnings.push('Manufacturer missing — will be marked Unknown');
  if (partNumber === 'Unknown') warnings.push('Part number missing — will be marked Unknown');

  return {
    rowNumber: idx + 1,
    status: errors.length > 0 ? 'error' : warnings.length > 0 ? 'warning' : 'valid',
    errors,
    warnings,
    data: {
      title,
      category,
      manufacturer,
      partNumber,
      supplierSku,
      crossReferences,
      specifications,
      compatibleMachines: String(raw.compatibleMachines || '').trim(),
      condition,
      quantity: Number.isFinite(quantityNum) ? quantityNum : 0,
      unit,
      price,
      priceBasis,
      taxesIncluded,
      deliveryNotes: String(raw.deliveryNotes || '').trim(),
      warrantyTerms: String(raw.warrantyTerms || '').trim(),
      knownDefects: String(raw.knownDefects || '').trim(),
      repairHistory: String(raw.repairHistory || '').trim(),
      storageLimitations: String(raw.storageLimitations || '').trim(),
      isSafetyCritical,
      visibility,
    },
  };
}

// Preview CSV/XLSX import (FR-05)
router.post('/listings/import/preview', requireAuth, uploadMem.single('file'), (req, res) => {
  if (!hasSupplierRole(req.auth.user)) {
    return res.status(403).json({ error: 'Supplier role required to import inventory.' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a .csv or .xlsx spreadsheet file.' });
  }

  try {
    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      return res.status(400).json({ error: 'Spreadsheet has no sheets.' });
    }
    const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
    if (!rawRows.length) {
      return res.status(400).json({ error: 'Spreadsheet has no data rows.' });
    }

    const validatedRows = rawRows.slice(0, 500).map((r, i) => validateImportRow(r, i));
    const summary = {
      totalRows: validatedRows.length,
      validCount: validatedRows.filter((r) => r.status === 'valid').length,
      warningCount: validatedRows.filter((r) => r.status === 'warning').length,
      errorCount: validatedRows.filter((r) => r.status === 'error').length,
    };

    res.json({ fileName: req.file.originalname, summary, rows: validatedRows });
  } catch (err) {
    res.status(400).json({ error: `Unable to parse spreadsheet: ${err.message}` });
  }
});

// Commit validated rows from preview (FR-05)
router.post('/listings/import/commit', requireAuth, (req, res) => {
  if (!hasSupplierRole(req.auth.user)) {
    return res.status(403).json({ error: 'Supplier role required to import inventory.' });
  }
  const { rows } = req.body || {};
  if (!Array.isArray(rows) || !rows.length) {
    return res.status(400).json({ error: 'No rows provided to import.' });
  }

  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(req.auth.organisation.id);
  const now = new Date().toISOString();
  const imported = [];
  const skipped = [];

  withTransaction(() => {
    rows.forEach((row, idx) => {
      const checked = validateImportRow(row.data || row, idx);
      if (checked.errors.length > 0) {
        skipped.push({
          rowNumber: row.rowNumber || idx + 1,
          title: checked.data.title || '(unnamed)',
          errors: checked.errors,
        });
        return;
      }

      const d = checked.data;
      const id = `prt_${crypto.randomUUID().slice(0, 10)}`;
      db.prepare(`
        INSERT INTO spare_part_listings (
          id, supplierOrganisationId, title, category, manufacturer, partNumber, supplierSku,
          crossReferences, specifications, compatibleMachines, condition, quantity, reservedQuantity,
          unit, price, priceBasis, taxesIncluded, deliveryNotes, warrantyTerms, knownDefects,
          repairHistory, storageLimitations, isSafetyCritical, visibility, photos, evidenceRefs,
          stockConfirmedAt, status, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', '[]', ?, 'Active', ?, ?)
      `).run(
        id,
        org.id,
        d.title,
        d.category,
        d.manufacturer,
        d.partNumber,
        d.supplierSku,
        JSON.stringify(d.crossReferences),
        JSON.stringify(d.specifications),
        d.compatibleMachines,
        d.condition,
        d.quantity,
        d.unit,
        d.price,
        d.priceBasis,
        d.taxesIncluded ? 1 : 0,
        d.deliveryNotes,
        d.warrantyTerms,
        d.knownDefects,
        d.repairHistory,
        d.storageLimitations,
        d.isSafetyCritical ? 1 : 0,
        d.visibility,
        now,
        now,
        now
      );

      imported.push({ id, title: d.title, partNumber: d.partNumber, quantity: d.quantity });
    });

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: org.id,
      entityType: 'Listing',
      entityId: org.id,
      action: 'INVENTORY_SPREADSHEET_IMPORTED',
      afterSummary: { importedCount: imported.length, skippedCount: skipped.length },
    });
  });

  // Trigger open request alerts for imported items
  for (const item of imported) {
    const row = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(item.id);
    if (row) alertMatchingOpenRequests(formatListingRow(row, org, []), org);
  }

  res.status(201).json({
    importedCount: imported.length,
    skippedCount: skipped.length,
    imported,
    skipped,
  });
});

// Get single part detail (Section 8, Section 10)
router.get('/listings/:id', optionalAuth, (req, res) => {
  expireOverdueReservations();

  const row = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Spare part listing not found.' });

  const orgRow = db.prepare('SELECT * FROM organisations WHERE id = ?').get(row.supplierOrganisationId);
  const viewerOrgId = req.auth?.organisation?.id;
  const isOwner = viewerOrgId === row.supplierOrganisationId;
  const isAdmin = req.auth?.user?.roles?.includes('admin');

  if (row.status === 'Archived' && !isOwner && !isAdmin) {
    return res.status(404).json({ error: 'Listing is archived.' });
  }
  if (row.visibility === 'Request-Only' && !isOwner && !isAdmin) {
    // Allow viewing only if buyer has an active/past enquiry for this listing
    const hasEnq = viewerOrgId
      ? db
          .prepare('SELECT id FROM enquiries WHERE listingId = ? AND buyerOrganisationId = ? LIMIT 1')
          .get(row.id, viewerOrgId)
      : null;
    if (!hasEnq) {
      return res.status(403).json({ error: 'This surplus listing is private/request-only.' });
    }
  }

  const evidence = db
    .prepare('SELECT * FROM evidence_documents WHERE listingId = ? ORDER BY createdAt DESC')
    .all(row.id);

  // Check if exact address can be disclosed (only owner, admin, or buyer with accepted enquiry)
  let addressDisclosed = isOwner || isAdmin;
  if (!addressDisclosed && viewerOrgId) {
    const enq = db
      .prepare(`
        SELECT id FROM enquiries
        WHERE supplierOrganisationId = ? AND buyerOrganisationId = ? AND addressDisclosed = 1
        LIMIT 1
      `)
      .get(row.supplierOrganisationId, viewerOrgId);
    if (enq) addressDisclosed = true;
  }

  const formatted = formatListingRow(row, orgRow, evidence, { includeExactAddress: addressDisclosed });

  if (addressDisclosed && formatted.supplier) {
    formatted.supplier.address = orgRow.address;
    formatted.supplier.contactPerson = orgRow.contactPerson;
    formatted.supplier.phone = orgRow.phone;
    formatted.supplier.email = orgRow.email;
  }

  // Distance calculation
  let distanceKm = null;
  if (req.auth?.organisation?.latitude && orgRow?.latitude) {
    const m = scoreListingMatch(
      { ...formatted, supplierLatitude: orgRow.latitude, supplierLongitude: orgRow.longitude },
      {},
      { lat: req.auth.organisation.latitude, lng: req.auth.organisation.longitude }
    );
    distanceKm = m.distanceKm;
  }

  const reviews = db
    .prepare(`
      SELECT r.*, o.displayName AS buyerName
      FROM reviews r
      JOIN organisations o ON o.id = r.buyerOrganisationId
      WHERE r.supplierOrganisationId = ?
      ORDER BY r.createdAt DESC
      LIMIT 8
    `)
    .all(row.supplierOrganisationId);

  res.json({
    listing: {
      ...formatted,
      distanceKm,
      addressDisclosed,
    },
    reviews,
  });
});

// Create manual listing (FR-04)
router.post('/listings', requireAuth, (req, res) => {
  if (!hasSupplierRole(req.auth.user)) {
    return res.status(403).json({
      error: 'Your account needs a supplier role (factory_supplier, dealer, or repair_shop) to create listings. Enable Supplier capability in Business Profile.',
    });
  }

  const {
    title,
    category,
    manufacturer = 'Unknown',
    partNumber = 'Unknown',
    supplierSku = '',
    crossReferences = [],
    specifications = {},
    compatibleMachines = '',
    condition,
    quantity,
    unit = 'pcs',
    price = null,
    priceBasis = 'Fixed',
    taxesIncluded = false,
    deliveryNotes = '',
    warrantyTerms = '',
    knownDefects = '',
    repairHistory = '',
    storageLimitations = '',
    isSafetyCritical = false,
    visibility = 'Public',
    photos = [],
    evidenceRefs = [],
  } = req.body || {};

  if (!title || !PART_CATEGORIES.includes(category) || !PART_CONDITIONS.includes(condition)) {
    return res.status(400).json({
      error: 'Valid title, category, and condition are required.',
    });
  }
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 0) {
    return res.status(400).json({ error: 'Quantity must be a non-negative integer.' });
  }

  const now = new Date().toISOString();
  const id = `prt_${crypto.randomUUID().slice(0, 10)}`;
  const orgId = req.auth.organisation.id;

  db.prepare(`
    INSERT INTO spare_part_listings (
      id, supplierOrganisationId, title, category, manufacturer, partNumber, supplierSku,
      crossReferences, specifications, compatibleMachines, condition, quantity, reservedQuantity,
      unit, price, priceBasis, taxesIncluded, deliveryNotes, warrantyTerms, knownDefects,
      repairHistory, storageLimitations, isSafetyCritical, visibility, photos, evidenceRefs,
      stockConfirmedAt, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?, ?)
  `).run(
    id,
    orgId,
    String(title).trim(),
    category,
    String(manufacturer || 'Unknown').trim() || 'Unknown',
    String(partNumber || 'Unknown').trim() || 'Unknown',
    String(supplierSku || '').trim(),
    JSON.stringify(Array.isArray(crossReferences) ? crossReferences : []),
    JSON.stringify(typeof specifications === 'object' && specifications !== null ? specifications : {}),
    String(compatibleMachines || '').trim(),
    condition,
    qty,
    PART_UNITS.includes(unit) ? unit : 'pcs',
    price !== null && price !== '' ? Number(price) : null,
    PRICE_BASES.includes(priceBasis) ? priceBasis : 'Fixed',
    taxesIncluded ? 1 : 0,
    String(deliveryNotes || '').trim(),
    String(warrantyTerms || '').trim(),
    String(knownDefects || '').trim(),
    String(repairHistory || '').trim(),
    String(storageLimitations || '').trim(),
    isSafetyCritical ? 1 : 0,
    visibility === 'Request-Only' ? 'Request-Only' : 'Public',
    JSON.stringify(Array.isArray(photos) ? photos : []),
    JSON.stringify(Array.isArray(evidenceRefs) ? evidenceRefs : []),
    now,
    now,
    now
  );

  const row = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(id);
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId);
  const formatted = formatListingRow(row, org, []);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: orgId,
    entityType: 'Listing',
    entityId: id,
    action: 'LISTING_CREATED',
    afterSummary: { title: formatted.title, partNumber: formatted.partNumber, quantity: qty, condition },
  });

  const matchedRequestsAlerted = alertMatchingOpenRequests(formatted, org);

  res.status(201).json({ listing: formatted, matchedRequestsAlerted });
});

// Update listing (FR-04)
router.patch('/listings/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Listing not found.' });

  const isAdmin = req.auth.user.roles.includes('admin');
  if (row.supplierOrganisationId !== req.auth.organisation.id && !isAdmin) {
    return res.status(403).json({ error: 'Only the owning supplier can update this listing.' });
  }

  const nextQty =
    req.body?.quantity !== undefined ? Number(req.body.quantity) : row.quantity;
  if (!Number.isInteger(nextQty) || nextQty < row.reservedQuantity) {
    return res.status(400).json({
      error: `Total quantity cannot be less than currently reserved quantity (${row.reservedQuantity}).`,
    });
  }

  const now = new Date().toISOString();
  const nextStatus = req.body?.status ?? row.status;
  const stockConfirmedAt = req.body?.confirmStock ? now : row.stockConfirmedAt;

  db.prepare(`
    UPDATE spare_part_listings SET
      title = ?, category = ?, manufacturer = ?, partNumber = ?, supplierSku = ?,
      crossReferences = ?, specifications = ?, compatibleMachines = ?, condition = ?,
      quantity = ?, unit = ?, price = ?, priceBasis = ?, taxesIncluded = ?,
      deliveryNotes = ?, warrantyTerms = ?, knownDefects = ?, repairHistory = ?,
      storageLimitations = ?, isSafetyCritical = ?, visibility = ?, photos = ?,
      status = ?, stockConfirmedAt = ?, updatedAt = ?
    WHERE id = ?
  `).run(
    req.body?.title !== undefined ? String(req.body.title).trim() : row.title,
    req.body?.category && PART_CATEGORIES.includes(req.body.category) ? req.body.category : row.category,
    req.body?.manufacturer !== undefined ? (String(req.body.manufacturer).trim() || 'Unknown') : row.manufacturer,
    req.body?.partNumber !== undefined ? (String(req.body.partNumber).trim() || 'Unknown') : row.partNumber,
    req.body?.supplierSku !== undefined ? String(req.body.supplierSku).trim() : row.supplierSku,
    req.body?.crossReferences !== undefined ? JSON.stringify(req.body.crossReferences) : row.crossReferences,
    req.body?.specifications !== undefined ? JSON.stringify(req.body.specifications) : row.specifications,
    req.body?.compatibleMachines !== undefined ? String(req.body.compatibleMachines).trim() : row.compatibleMachines,
    req.body?.condition && PART_CONDITIONS.includes(req.body.condition) ? req.body.condition : row.condition,
    nextQty,
    req.body?.unit && PART_UNITS.includes(req.body.unit) ? req.body.unit : row.unit,
    req.body?.price !== undefined ? (req.body.price === null || req.body.price === '' ? null : Number(req.body.price)) : row.price,
    req.body?.priceBasis && PRICE_BASES.includes(req.body.priceBasis) ? req.body.priceBasis : row.priceBasis,
    req.body?.taxesIncluded !== undefined ? (req.body.taxesIncluded ? 1 : 0) : row.taxesIncluded,
    req.body?.deliveryNotes !== undefined ? String(req.body.deliveryNotes).trim() : row.deliveryNotes,
    req.body?.warrantyTerms !== undefined ? String(req.body.warrantyTerms).trim() : row.warrantyTerms,
    req.body?.knownDefects !== undefined ? String(req.body.knownDefects).trim() : row.knownDefects,
    req.body?.repairHistory !== undefined ? String(req.body.repairHistory).trim() : row.repairHistory,
    req.body?.storageLimitations !== undefined ? String(req.body.storageLimitations).trim() : row.storageLimitations,
    req.body?.isSafetyCritical !== undefined ? (req.body.isSafetyCritical ? 1 : 0) : row.isSafetyCritical,
    req.body?.visibility === 'Request-Only' || req.body?.visibility === 'Public' ? req.body.visibility : row.visibility,
    req.body?.photos !== undefined ? JSON.stringify(req.body.photos) : row.photos,
    nextStatus,
    stockConfirmedAt,
    now,
    row.id
  );

  const updated = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(row.id);
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(row.supplierOrganisationId);
  const evidence = db.prepare('SELECT * FROM evidence_documents WHERE listingId = ?').all(row.id);
  const formatted = formatListingRow(updated, org, evidence);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Listing',
    entityId: row.id,
    action: 'LISTING_UPDATED',
    beforeSummary: { quantity: row.quantity, price: row.price, status: row.status },
    afterSummary: { quantity: updated.quantity, price: updated.price, status: updated.status },
  });

  if (updated.quantity > row.quantity || (row.status !== 'Active' && updated.status === 'Active')) {
    alertMatchingOpenRequests(formatted, org);
  }

  res.json({ listing: formatted });
});

// Quick stock confirmation (Section 8.1, Section 9)
router.post('/listings/:id/confirm-stock', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Listing not found.' });
  if (row.supplierOrganisationId !== req.auth.organisation.id && !req.auth.user.roles.includes('admin')) {
    return res.status(403).json({ error: 'Forbidden.' });
  }

  const nextQty = req.body?.quantity !== undefined ? Number(req.body.quantity) : row.quantity;
  if (!Number.isInteger(nextQty) || nextQty < row.reservedQuantity) {
    return res.status(400).json({
      error: `Quantity must be an integer >= reserved quantity (${row.reservedQuantity}).`,
    });
  }

  const now = new Date().toISOString();
  const nextStatus = row.status === 'Needs Reconfirmation' ? 'Active' : row.status;
  db.prepare(`
    UPDATE spare_part_listings
    SET quantity = ?, stockConfirmedAt = ?, status = ?, updatedAt = ?
    WHERE id = ?
  `).run(nextQty, now, nextStatus, now, row.id);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Listing',
    entityId: row.id,
    action: 'STOCK_CONFIRMED',
    beforeSummary: { quantity: row.quantity, stockConfirmedAt: row.stockConfirmedAt, status: row.status },
    afterSummary: { quantity: nextQty, stockConfirmedAt: now, status: nextStatus },
  });

  const updated = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(row.id);
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(row.supplierOrganisationId);
  res.json({ listing: formatListingRow(updated, org, []) });
});

export default router;
