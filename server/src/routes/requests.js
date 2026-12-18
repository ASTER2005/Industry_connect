import crypto from 'node:crypto';
import express from 'express';
import { db, parseJson } from '../db.js';
import { PART_CATEGORIES, PART_UNITS, URGENCY_LEVELS } from '../constants.js';
import { requireAuth, hasBuyerRole, hasSupplierRole } from '../utils/auth.js';
import { resolvePinCoordinates, scoreListingMatch, isListingStockStale } from '../utils/matching.js';
import { recordAuditEvent } from '../utils/audit.js';
import { notifyOrganisationUsers } from '../utils/notifications.js';

const router = express.Router();

function findCandidateMatchesForRequest(requestRow) {
  const reqSpecs = parseJson(requestRow.specifications, {});
  const buyerCoords = resolvePinCoordinates(requestRow.pinCode) || resolvePinCoordinates('560058');

  const rows = db
    .prepare(`
      SELECT l.*, o.displayName AS orgDisplayName, o.businessType AS orgBusinessType,
             o.industrialArea AS orgIndustrialArea, o.pinCode AS orgPinCode,
             o.verificationStatus AS orgVerificationStatus, o.avgResponseMinutes AS orgAvgResponseMinutes,
             o.latitude AS orgLatitude, o.longitude AS orgLongitude, o.staleThresholdDays AS orgStaleThresholdDays
      FROM spare_part_listings l
      JOIN organisations o ON o.id = l.supplierOrganisationId
      WHERE l.status IN ('Active', 'Needs Reconfirmation')
        AND l.supplierOrganisationId != ?
        AND o.accountStatus = 'Active'
        AND (l.quantity - l.reservedQuantity) > 0
    `)
    .all(requestRow.buyerOrganisationId);

  const candidates = [];
  for (const row of rows) {
    const org = {
      id: row.supplierOrganisationId,
      displayName: row.orgDisplayName,
      businessType: row.orgBusinessType,
      industrialArea: row.orgIndustrialArea,
      pinCode: row.orgPinCode,
      verificationStatus: row.orgVerificationStatus,
      avgResponseMinutes: row.orgAvgResponseMinutes,
      latitude: row.orgLatitude,
      longitude: row.orgLongitude,
      staleThresholdDays: row.orgStaleThresholdDays,
    };
    const isStale = isListingStockStale(row, org);
    const match = scoreListingMatch(
      {
        ...row,
        specifications: parseJson(row.specifications, {}),
        crossReferences: parseJson(row.crossReferences, []),
        isStale,
        supplierLatitude: org.latitude,
        supplierLongitude: org.longitude,
        supplierVerificationStatus: org.verificationStatus,
        supplierAvgResponseMinutes: org.avgResponseMinutes,
      },
      {
        q: requestRow.title,
        partNumber: requestRow.partNumber,
        manufacturer: requestRow.manufacturer,
        machineModel: requestRow.machineModel,
        category: requestRow.category,
        specs: reqSpecs,
      },
      buyerCoords
    );

    if (match.matchedQuery && (match.matchKind === 'Exact Identifier Match' || match.score >= 38)) {
      candidates.push({
        listingId: row.id,
        title: row.title,
        category: row.category,
        manufacturer: row.manufacturer,
        partNumber: row.partNumber,
        condition: row.condition,
        availableQuantity: match.availableQuantity,
        unit: row.unit,
        price: row.price,
        priceBasis: row.priceBasis,
        visibility: row.visibility,
        stockConfirmedAt: row.stockConfirmedAt,
        isStale,
        supplierOrganisationId: row.supplierOrganisationId,
        supplierName: org.displayName,
        supplierArea: org.industrialArea,
        supplierVerificationStatus: org.verificationStatus,
        distanceKm: match.distanceKm,
        matchKind: match.matchKind,
        matchConfidence: match.matchConfidence,
        matchReasons: match.matchReasons,
        matchScore: match.score,
      });
    }
  }

  candidates.sort((a, b) => b.matchScore - a.matchScore || (a.distanceKm ?? 999) - (b.distanceKm ?? 999));
  return candidates;
}

router.get('/requests', requireAuth, (req, res) => {
  const scope = req.query.scope || 'mine';
  let rows;
  if (scope === 'open_opportunities' && hasSupplierRole(req.auth.user)) {
    rows = db
      .prepare(`
        SELECT r.*, o.displayName AS buyerName, o.industrialArea AS buyerArea
        FROM spare_part_requests r
        JOIN organisations o ON o.id = r.buyerOrganisationId
        WHERE r.status IN ('Open', 'Matched') AND r.buyerOrganisationId != ?
        ORDER BY CASE WHEN r.urgency = 'Urgent' THEN 0 ELSE 1 END, r.createdAt DESC
      `)
      .all(req.auth.organisation.id);
  } else {
    rows = db
      .prepare(`
        SELECT r.*, o.displayName AS buyerName, o.industrialArea AS buyerArea
        FROM spare_part_requests r
        JOIN organisations o ON o.id = r.buyerOrganisationId
        WHERE r.buyerOrganisationId = ?
        ORDER BY r.createdAt DESC
      `)
      .all(req.auth.organisation.id);
  }

  const formatted = rows.map((r) => {
    const matches = findCandidateMatchesForRequest(r);
    return {
      ...r,
      specifications: parseJson(r.specifications, {}),
      attachments: parseJson(r.attachments, []),
      matchCount: matches.length,
      topMatches: matches.slice(0, 3),
    };
  });

  res.json({ requests: formatted });
});

router.get('/requests/:id', requireAuth, (req, res) => {
  const row = db
    .prepare(`
      SELECT r.*, o.displayName AS buyerName, o.industrialArea AS buyerArea
      FROM spare_part_requests r
      JOIN organisations o ON o.id = r.buyerOrganisationId
      WHERE r.id = ?
    `)
    .get(req.params.id);

  if (!row) return res.status(404).json({ error: 'Request not found.' });

  const matches = findCandidateMatchesForRequest(row);
  res.json({
    request: {
      ...row,
      specifications: parseJson(row.specifications, {}),
      attachments: parseJson(row.attachments, []),
    },
    matches,
  });
});

router.post('/requests', requireAuth, (req, res) => {
  if (!hasBuyerRole(req.auth.user)) {
    return res.status(403).json({ error: 'Buyer role required to create spare-part requests.' });
  }

  const {
    title,
    category,
    manufacturer = '',
    partNumber = '',
    machineModel = '',
    specifications = {},
    quantity = 1,
    unit = 'pcs',
    urgency = 'Normal',
    requiredBy = '',
    industrialArea = req.auth.organisation.industrialArea,
    pinCode = req.auth.organisation.pinCode,
    notes = '',
    attachments = [],
  } = req.body || {};

  if (!title || !PART_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Valid part title and category are required.' });
  }
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'Quantity must be at least 1.' });
  }

  const now = new Date().toISOString();
  const id = `req_${crypto.randomUUID().slice(0, 10)}`;
  const validUrgency = URGENCY_LEVELS.includes(urgency) ? urgency : 'Normal';
  const isPriorityUrgency = validUrgency === 'Urgent' || validUrgency === 'Critical';

  db.prepare(`
    INSERT INTO spare_part_requests (
      id, buyerOrganisationId, createdByUserId, title, category, manufacturer, partNumber,
      machineModel, specifications, quantity, unit, urgency, requiredBy, industrialArea, pinCode,
      notes, attachments, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)
  `).run(
    id,
    req.auth.organisation.id,
    req.auth.user.id,
    String(title).trim(),
    category,
    String(manufacturer || '').trim(),
    String(partNumber || '').trim(),
    String(machineModel || '').trim(),
    JSON.stringify(typeof specifications === 'object' && specifications !== null ? specifications : {}),
    qty,
    PART_UNITS.includes(unit) ? unit : 'pcs',
    validUrgency,
    requiredBy || null,
    String(industrialArea).trim(),
    String(pinCode).trim(),
    String(notes || '').trim(),
    JSON.stringify(Array.isArray(attachments) ? attachments : []),
    now,
    now
  );

  const reqRow = db.prepare('SELECT * FROM spare_part_requests WHERE id = ?').get(id);
  const matches = findCandidateMatchesForRequest(reqRow);

  if (matches.length > 0) {
    db.prepare("UPDATE spare_part_requests SET status = 'Matched', updatedAt = ? WHERE id = ?").run(now, id);
    reqRow.status = 'Matched';
  }

  // Automation (Section 9): For Urgent / Critical requests, find potentially matching suppliers, rate-limit alerts & label match confidence
  let suppliersAlerted = 0;
  if (isPriorityUrgency) {
    const notifiedOrgs = new Set();
    for (const m of matches.slice(0, 5)) {
      if (notifiedOrgs.has(m.supplierOrganisationId)) continue;
      notifiedOrgs.add(m.supplierOrganisationId);
      notifyOrganisationUsers(m.supplierOrganisationId, {
        type: 'urgent_request_match',
        title: `${validUrgency.toUpperCase()} Part Request (${m.matchKind})`,
        body: `Nearby factory in ${industrialArea} urgently needs "${title}" (${qty} ${unit}). Matched against your listing "${m.title}" [${m.matchConfidence}]. Please confirm actual stock before accepting.`,
        referenceType: 'Request',
        referenceId: id,
        isUrgent: true,
      });
      suppliersAlerted++;
    }
  }

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Request',
    entityId: id,
    action: 'SPARE_PART_REQUEST_CREATED',
    afterSummary: { title, category, urgency: validUrgency, matchCount: matches.length, suppliersAlerted },
  });

  res.status(201).json({
    request: {
      ...reqRow,
      specifications: parseJson(reqRow.specifications, {}),
      attachments: parseJson(reqRow.attachments, []),
    },
    matches,
    suppliersAlerted,
  });
});

router.patch('/requests/:id', requireAuth, (req, res) => {
  const row = db.prepare('SELECT * FROM spare_part_requests WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Request not found.' });
  if (row.buyerOrganisationId !== req.auth.organisation.id && !req.auth.user.roles.includes('admin')) {
    return res.status(403).json({ error: 'Only the requesting organisation can update this request.' });
  }

  const allowed = ['Open', 'Matched', 'Fulfilled', 'Closed', 'Cancelled'];
  const nextStatus = allowed.includes(req.body?.status) ? req.body.status : row.status;
  const now = new Date().toISOString();

  db.prepare('UPDATE spare_part_requests SET status = ?, notes = ?, updatedAt = ? WHERE id = ?').run(
    nextStatus,
    req.body?.notes !== undefined ? String(req.body.notes).trim() : row.notes,
    now,
    row.id
  );

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Request',
    entityId: row.id,
    action: 'REQUEST_STATUS_UPDATED',
    beforeSummary: { status: row.status },
    afterSummary: { status: nextStatus },
  });

  const updated = db.prepare('SELECT * FROM spare_part_requests WHERE id = ?').get(row.id);
  res.json({ request: updated });
});

export default router;
