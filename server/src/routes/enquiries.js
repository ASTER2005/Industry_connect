import crypto from 'node:crypto';
import express from 'express';
import { db, parseJson, withTransaction } from '../db.js';
import { DEFAULT_RESERVATION_HOURS, PART_CONDITIONS, PRICE_BASES, URGENCY_LEVELS } from '../constants.js';
import { requireAuth, hasBuyerRole, hasSupplierRole, buildSupplierDisclosure } from '../utils/auth.js';
import { recordAuditEvent } from '../utils/audit.js';
import { emitToOrganisation, notifyOrganisationUsers } from '../utils/notifications.js';
import { expireOverdueReservations } from '../utils/reservations.js';

const router = express.Router();

function enrichEnquiry(enq, viewerOrgId, isAdmin = false) {
  const listing = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(enq.listingId);
  const buyerOrg = db.prepare('SELECT * FROM organisations WHERE id = ?').get(enq.buyerOrganisationId);
  const supplierOrg = db.prepare('SELECT * FROM organisations WHERE id = ?').get(enq.supplierOrganisationId);
  const reservation = db
    .prepare('SELECT * FROM reservations WHERE enquiryId = ? ORDER BY createdAt DESC LIMIT 1')
    .get(enq.id);
  const transaction = db.prepare('SELECT * FROM transactions WHERE enquiryId = ?').get(enq.id);
  const review = db.prepare('SELECT * FROM reviews WHERE enquiryId = ?').get(enq.id);

  const discloseParties = Boolean(enq.addressDisclosed) || isAdmin;
  const isBuyer = viewerOrgId === enq.buyerOrganisationId;
  const isSupplier = viewerOrgId === enq.supplierOrganisationId;

  return {
    ...enq,
    addressDisclosed: Boolean(enq.addressDisclosed),
    listing: listing
      ? {
          id: listing.id,
          title: listing.title,
          category: listing.category,
          manufacturer: listing.manufacturer,
          partNumber: listing.partNumber,
          condition: listing.condition,
          quantity: listing.quantity,
          reservedQuantity: listing.reservedQuantity,
          availableQuantity: Math.max(0, listing.quantity - listing.reservedQuantity),
          unit: listing.unit,
          price: listing.price,
          priceBasis: listing.priceBasis,
          taxesIncluded: Boolean(listing.taxesIncluded),
          isSafetyCritical: Boolean(listing.isSafetyCritical),
          stockConfirmedAt: listing.stockConfirmedAt,
        }
      : null,
    buyerOrganisation: buyerOrg
      ? {
          id: buyerOrg.id,
          displayName: buyerOrg.displayName,
          businessType: buyerOrg.businessType,
          industrialArea: buyerOrg.industrialArea,
          pinCode: buyerOrg.pinCode,
          verificationStatus: buyerOrg.verificationStatus,
          ...(isBuyer || discloseParties
            ? {
                address: buyerOrg.address,
                contactPerson: buyerOrg.contactPerson,
                phone: buyerOrg.phone,
                email: buyerOrg.email,
              }
            : {}),
        }
      : null,
    supplierOrganisation: supplierOrg
      ? (() => {
          const disclosure = buildSupplierDisclosure(supplierOrg, {
            includeExactAddress: isSupplier || discloseParties,
          });
          return {
            id: supplierOrg.id,
            displayName: supplierOrg.displayName,
            businessType: supplierOrg.businessType,
            industrialArea: supplierOrg.industrialArea,
            pinCode: supplierOrg.pinCode,
            operatingHours: supplierOrg.operatingHours,
            verificationStatus: supplierOrg.verificationStatus,
            avgResponseMinutes: supplierOrg.avgResponseMinutes,
            optionalContactChannels: disclosure.optionalContactChannels,
            locationDirections: disclosure.locationDirections,
            ...(isSupplier || discloseParties
              ? {
                  address: supplierOrg.address,
                  contactPerson: supplierOrg.contactPerson,
                  phone: supplierOrg.phone,
                  email: supplierOrg.email,
                }
              : {}),
          };
        })()
      : null,
    reservation: reservation || null,
    transaction: transaction || null,
    review: review || null,
  };
}

function updateSupplierResponseMetrics(supplierOrgId, responseSeconds) {
  const org = db.prepare('SELECT totalResponses, avgResponseMinutes FROM organisations WHERE id = ?').get(supplierOrgId);
  if (!org) return;
  const count = org.totalResponses || 0;
  const prevAvg = org.avgResponseMinutes ?? 0;
  const nextMinutes = Math.max(1, Math.round(responseSeconds / 60));
  const nextAvg = count === 0 ? nextMinutes : Math.round(((prevAvg * count + nextMinutes) / (count + 1)) * 10) / 10;
  db.prepare('UPDATE organisations SET totalResponses = ?, avgResponseMinutes = ? WHERE id = ?').run(
    count + 1,
    nextAvg,
    supplierOrgId
  );
}

router.get('/enquiries', requireAuth, (req, res) => {
  expireOverdueReservations();
  const roleFilter = req.query.role || 'all';
  const orgId = req.auth.organisation.id;
  const isAdmin = req.auth.user.roles.includes('admin');

  let rows;
  if (isAdmin && req.query.all === 'true') {
    rows = db.prepare('SELECT * FROM enquiries ORDER BY updatedAt DESC').all();
  } else if (roleFilter === 'buyer') {
    rows = db.prepare('SELECT * FROM enquiries WHERE buyerOrganisationId = ? ORDER BY updatedAt DESC').all(orgId);
  } else if (roleFilter === 'supplier') {
    rows = db.prepare('SELECT * FROM enquiries WHERE supplierOrganisationId = ? ORDER BY updatedAt DESC').all(orgId);
  } else {
    rows = db
      .prepare('SELECT * FROM enquiries WHERE buyerOrganisationId = ? OR supplierOrganisationId = ? ORDER BY updatedAt DESC')
      .all(orgId, orgId);
  }

  res.json({
    enquiries: rows.map((r) => enrichEnquiry(r, orgId, isAdmin)),
  });
});

router.get('/enquiries/:id', requireAuth, (req, res) => {
  expireOverdueReservations();
  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });

  const orgId = req.auth.organisation.id;
  const isAdmin = req.auth.user.roles.includes('admin');
  if (enq.buyerOrganisationId !== orgId && enq.supplierOrganisationId !== orgId && !isAdmin) {
    return res.status(403).json({ error: 'You do not have access to this enquiry.' });
  }

  const messages = db
    .prepare(`
      SELECT m.*, u.name AS senderName, o.displayName AS senderOrgName
      FROM enquiry_messages m
      JOIN users u ON u.id = m.senderUserId
      JOIN organisations o ON o.id = m.senderOrganisationId
      WHERE m.enquiryId = ?
      ORDER BY m.createdAt ASC
    `)
    .all(enq.id);

  res.json({
    enquiry: enrichEnquiry(enq, orgId, isAdmin),
    messages,
  });
});

// Create enquiry (FR-09)
router.post('/enquiries', requireAuth, (req, res) => {
  if (!hasBuyerRole(req.auth.user)) {
    return res.status(403).json({ error: 'Buyer role required to send an enquiry.' });
  }

  const {
    listingId,
    requestId = null,
    requestedQuantity = 1,
    urgency = 'Normal',
    requiredBy = '',
    message,
  } = req.body || {};

  if (!listingId || !message) {
    return res.status(400).json({ error: 'Listing ID and enquiry message are required.' });
  }

  const listing = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(listingId);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  if (listing.supplierOrganisationId === req.auth.organisation.id) {
    return res.status(400).json({ error: 'You cannot send an enquiry to your own organisation listing.' });
  }

  const qty = Number(requestedQuantity);
  if (!Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'Requested quantity must be a positive integer.' });
  }

  const now = new Date().toISOString();
  const id = `enq_${crypto.randomUUID().slice(0, 10)}`;
  const validUrgency = URGENCY_LEVELS.includes(urgency) ? urgency : 'Normal';
  const isPriorityUrgency = validUrgency === 'Urgent' || validUrgency === 'Critical';

  withTransaction(() => {
    db.prepare(`
      INSERT INTO enquiries (
        id, requestId, listingId, buyerOrganisationId, buyerUserId, supplierOrganisationId,
        requestedQuantity, urgency, requiredBy, message, status, addressDisclosed, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Enquiry Sent', 0, ?, ?)
    `).run(
      id,
      requestId || null,
      listing.id,
      req.auth.organisation.id,
      req.auth.user.id,
      listing.supplierOrganisationId,
      qty,
      validUrgency,
      requiredBy || null,
      String(message).trim(),
      now,
      now
    );

    db.prepare(`
      INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
      VALUES (?, ?, ?, ?, 'buyer', ?, 'message', ?)
    `).run(`msg_${crypto.randomUUID().slice(0, 10)}`, id, req.auth.user.id, req.auth.organisation.id, String(message).trim(), now);

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: req.auth.organisation.id,
      entityType: 'Enquiry',
      entityId: id,
      action: 'ENQUIRY_SENT',
      afterSummary: { listingId: listing.id, requestedQuantity: qty, urgency: validUrgency },
    });
  });

  notifyOrganisationUsers(listing.supplierOrganisationId, {
    type: isPriorityUrgency ? 'urgent_enquiry_received' : 'enquiry_received',
    title: `${isPriorityUrgency ? `${validUrgency.toUpperCase()} ` : ''}Enquiry for ${listing.title}`,
    body: `${req.auth.organisation.displayName} (${req.auth.organisation.industrialArea}) requested ${qty} ${listing.unit}. Confirm stock, condition and price before accepting.`,
    referenceType: 'Enquiry',
    referenceId: id,
    isUrgent: isPriorityUrgency,
  });

  emitToOrganisation(listing.supplierOrganisationId, 'enquiry:updated', { enquiryId: id, status: 'Enquiry Sent' });

  const created = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(id);
  res.status(201).json({ enquiry: enrichEnquiry(created, req.auth.organisation.id) });
});

// Send chat/clarification message in enquiry thread
router.post('/enquiries/:id/messages', requireAuth, (req, res) => {
  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });

  const orgId = req.auth.organisation.id;
  if (enq.buyerOrganisationId !== orgId && enq.supplierOrganisationId !== orgId) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const { body } = req.body || {};
  if (!body || !String(body).trim()) {
    return res.status(400).json({ error: 'Message body cannot be empty.' });
  }

  const now = new Date().toISOString();
  const senderRole = orgId === enq.supplierOrganisationId ? 'supplier' : 'buyer';
  const msgId = `msg_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare(`
    INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, 'message', ?)
  `).run(msgId, enq.id, req.auth.user.id, orgId, senderRole, String(body).trim(), now);

  if (senderRole === 'supplier' && ['Enquiry Sent', 'Clarification Requested'].includes(enq.status)) {
    const firstRespSec = enq.firstResponseSeconds ?? Math.max(1, Math.round((Date.now() - Date.parse(enq.createdAt)) / 1000));
    db.prepare(`
      UPDATE enquiries
      SET status = 'Supplier Responded', respondedAt = COALESCE(respondedAt, ?), firstResponseSeconds = ?, updatedAt = ?
      WHERE id = ?
    `).run(now, firstRespSec, now, enq.id);
    if (!enq.respondedAt) updateSupplierResponseMetrics(enq.supplierOrganisationId, firstRespSec);
  } else {
    db.prepare('UPDATE enquiries SET updatedAt = ? WHERE id = ?').run(now, enq.id);
  }

  const partnerOrgId = senderRole === 'supplier' ? enq.buyerOrganisationId : enq.supplierOrganisationId;
  notifyOrganisationUsers(partnerOrgId, {
    type: 'enquiry_message',
    title: 'New Message on Spare-Part Enquiry',
    body: `${req.auth.organisation.displayName}: ${String(body).trim().slice(0, 120)}`,
    referenceType: 'Enquiry',
    referenceId: enq.id,
  });
  emitToOrganisation(partnerOrgId, 'enquiry:updated', { enquiryId: enq.id });

  const msg = db
    .prepare(`
      SELECT m.*, u.name AS senderName, o.displayName AS senderOrgName
      FROM enquiry_messages m
      JOIN users u ON u.id = m.senderUserId
      JOIN organisations o ON o.id = m.senderOrganisationId
      WHERE m.id = ?
    `)
    .get(msgId);

  res.status(201).json({ message: msg });
});

// Supplier response: accept (with atomic reservation!), clarify, or reject (FR-10, FR-12)
router.post('/enquiries/:id/respond', requireAuth, (req, res) => {
  expireOverdueReservations();

  if (!hasSupplierRole(req.auth.user)) {
    return res.status(403).json({ error: 'Supplier role required.' });
  }

  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });
  if (enq.supplierOrganisationId !== req.auth.organisation.id) {
    return res.status(403).json({ error: 'Only the listing supplier can respond to this enquiry.' });
  }
  if (['Completed', 'Cancelled', 'Rejected'].includes(enq.status)) {
    return res.status(400).json({ error: `Cannot respond to enquiry in status "${enq.status}".` });
  }

  const {
    action, // 'accept' | 'clarify' | 'reject'
    responseMessage = '',
    confirmedQuantity,
    confirmedCondition,
    confirmedPrice,
    confirmedPriceBasis = 'Fixed',
    confirmedTerms = '',
    fulfilmentOption = 'Pickup at Supplier Premises',
    reservationHours = DEFAULT_RESERVATION_HOURS,
  } = req.body || {};

  if (!['accept', 'clarify', 'reject'].includes(action)) {
    return res.status(400).json({ error: 'Action must be accept, clarify, or reject.' });
  }

  const now = new Date().toISOString();
  const firstRespSec =
    enq.firstResponseSeconds ?? Math.max(1, Math.round((Date.now() - Date.parse(enq.createdAt)) / 1000));

  if (action === 'clarify') {
    if (!String(responseMessage).trim()) {
      return res.status(400).json({ error: 'Please provide a clarification question or message.' });
    }
    withTransaction(() => {
      db.prepare(`
        UPDATE enquiries
        SET status = 'Clarification Requested', responseMessage = ?, respondedAt = COALESCE(respondedAt, ?),
            firstResponseSeconds = ?, updatedAt = ?
        WHERE id = ?
      `).run(String(responseMessage).trim(), now, firstRespSec, now, enq.id);

      db.prepare(`
        INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
        VALUES (?, ?, ?, ?, 'supplier', ?, 'clarification_request', ?)
      `).run(`msg_${crypto.randomUUID().slice(0, 10)}`, enq.id, req.auth.user.id, req.auth.organisation.id, String(responseMessage).trim(), now);

      if (!enq.respondedAt) updateSupplierResponseMetrics(enq.supplierOrganisationId, firstRespSec);

      recordAuditEvent({
        actorUserId: req.auth.user.id,
        actorName: req.auth.user.name,
        actorOrganisationId: req.auth.organisation.id,
        entityType: 'Enquiry',
        entityId: enq.id,
        action: 'ENQUIRY_CLARIFICATION_REQUESTED',
        beforeSummary: { status: enq.status },
        afterSummary: { status: 'Clarification Requested' },
      });
    });

    notifyOrganisationUsers(enq.buyerOrganisationId, {
      type: 'enquiry_clarification',
      title: 'Supplier Requested Clarification',
      body: String(responseMessage).trim(),
      referenceType: 'Enquiry',
      referenceId: enq.id,
    });
    emitToOrganisation(enq.buyerOrganisationId, 'enquiry:updated', { enquiryId: enq.id, status: 'Clarification Requested' });

    const updated = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enq.id);
    return res.json({ enquiry: enrichEnquiry(updated, req.auth.organisation.id) });
  }

  if (action === 'reject') {
    const reasonText = String(responseMessage).trim() || 'Part unavailable or terms cannot be fulfilled.';
    withTransaction(() => {
      db.prepare(`
        UPDATE enquiries
        SET status = 'Rejected', responseMessage = ?, respondedAt = COALESCE(respondedAt, ?),
            firstResponseSeconds = ?, updatedAt = ?
        WHERE id = ?
      `).run(reasonText, now, firstRespSec, now, enq.id);

      db.prepare(`
        INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
        VALUES (?, ?, ?, ?, 'supplier', ?, 'rejection', ?)
      `).run(`msg_${crypto.randomUUID().slice(0, 10)}`, enq.id, req.auth.user.id, req.auth.organisation.id, reasonText, now);

      if (!enq.respondedAt) updateSupplierResponseMetrics(enq.supplierOrganisationId, firstRespSec);

      recordAuditEvent({
        actorUserId: req.auth.user.id,
        actorName: req.auth.user.name,
        actorOrganisationId: req.auth.organisation.id,
        entityType: 'Enquiry',
        entityId: enq.id,
        action: 'ENQUIRY_REJECTED',
        beforeSummary: { status: enq.status },
        afterSummary: { status: 'Rejected', reason: reasonText },
      });
    });

    notifyOrganisationUsers(enq.buyerOrganisationId, {
      type: 'enquiry_rejected',
      title: 'Supplier Declined Enquiry',
      body: `${req.auth.organisation.displayName} could not fulfil this enquiry: ${reasonText}`,
      referenceType: 'Enquiry',
      referenceId: enq.id,
    });
    emitToOrganisation(enq.buyerOrganisationId, 'enquiry:updated', { enquiryId: enq.id, status: 'Rejected' });

    const updated = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enq.id);
    return res.json({ enquiry: enrichEnquiry(updated, req.auth.organisation.id) });
  }

  // ACCEPT & RESERVE (FR-10, FR-12): Explicit confirmation + Atomic stock check/update
  const qty = Number(confirmedQuantity);
  if (!Number.isInteger(qty) || qty < 1) {
    return res.status(400).json({ error: 'Confirmed quantity must be a positive integer.' });
  }
  if (!PART_CONDITIONS.includes(confirmedCondition)) {
    return res.status(400).json({ error: 'Explicit confirmation of part condition is required.' });
  }
  const basis = PRICE_BASES.includes(confirmedPriceBasis) ? confirmedPriceBasis : 'Fixed';
  const priceNum = confirmedPrice !== null && confirmedPrice !== '' && confirmedPrice !== undefined ? Number(confirmedPrice) : null;
  if (basis !== 'Quote on request' && (priceNum === null || !Number.isFinite(priceNum) || priceNum < 0)) {
    return res.status(400).json({ error: 'Confirmed unit price is required when price basis is Fixed or Negotiable.' });
  }

  const hours = Math.max(1, Math.min(168, Number(reservationHours) || DEFAULT_RESERVATION_HOURS));
  const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
  const reservationId = `rsv_${crypto.randomUUID().slice(0, 10)}`;
  const transactionId = `txn_${crypto.randomUUID().slice(0, 10)}`;

  try {
    withTransaction(() => {
      const freshListing = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(enq.listingId);
      if (!freshListing) {
        const err = new Error('Listing no longer exists.');
        err.status = 404;
        throw err;
      }

      const existingActive = db
        .prepare("SELECT id FROM reservations WHERE enquiryId = ? AND status = 'Active'")
        .get(enq.id);
      if (existingActive) {
        const err = new Error('This enquiry already has an active reservation.');
        err.status = 409;
        throw err;
      }

      const available = (freshListing.quantity || 0) - (freshListing.reservedQuantity || 0);
      if (qty > available) {
        const err = new Error(
          `Insufficient available stock to reserve ${qty} ${freshListing.unit}. Only ${available} ${freshListing.unit} available (${freshListing.quantity} total, ${freshListing.reservedQuantity} reserved).`
        );
        err.status = 409;
        throw err;
      }

      const nextReserved = (freshListing.reservedQuantity || 0) + qty;
      const nextListingStatus = freshListing.status === 'Needs Reconfirmation' ? 'Active' : freshListing.status;

      db.prepare(`
        UPDATE spare_part_listings
        SET reservedQuantity = ?, stockConfirmedAt = ?, status = ?, updatedAt = ?
        WHERE id = ?
      `).run(nextReserved, now, nextListingStatus, now, freshListing.id);

      db.prepare(`
        INSERT INTO reservations (id, listingId, enquiryId, quantity, expiresAt, status, createdBy, createdAt)
        VALUES (?, ?, ?, ?, ?, 'Active', ?, ?)
      `).run(reservationId, freshListing.id, enq.id, qty, expiresAt, req.auth.user.id, now);

      db.prepare(`
        UPDATE enquiries SET
          confirmedQuantity = ?, confirmedCondition = ?, confirmedPrice = ?, confirmedPriceBasis = ?,
          confirmedTerms = ?, fulfilmentOption = ?, responseMessage = ?, status = 'Reserved', addressDisclosed = 1,
          respondedAt = COALESCE(respondedAt, ?), firstResponseSeconds = ?, updatedAt = ?
        WHERE id = ?
      `).run(
        qty,
        confirmedCondition,
        priceNum,
        basis,
        String(confirmedTerms || '').trim(),
        String(fulfilmentOption || 'Pickup at Supplier Premises').trim(),
        String(responseMessage || `Confirmed ${qty} ${freshListing.unit} (${confirmedCondition}) reserved for ${hours}h.`).trim(),
        now,
        firstRespSec,
        now,
        enq.id
      );

      db.prepare(`
        INSERT INTO transactions (
          id, enquiryId, buyerOrganisationId, supplierOrganisationId,
          agreedQuantity, agreedPrice, agreedTerms, fulfilmentOption, fulfilmentStatus, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Reserved', ?, ?)
      `).run(
        transactionId,
        enq.id,
        enq.buyerOrganisationId,
        enq.supplierOrganisationId,
        qty,
        priceNum,
        String(confirmedTerms || `${basis}${priceNum !== null ? ` ₹${priceNum}` : ''}`).trim(),
        String(fulfilmentOption || 'Pickup at Supplier Premises').trim(),
        now,
        now
      );

      db.prepare(`
        INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
        VALUES (?, ?, ?, ?, 'supplier', ?, 'acceptance', ?)
      `).run(
        `msg_${crypto.randomUUID().slice(0, 10)}`,
        enq.id,
        req.auth.user.id,
        req.auth.organisation.id,
        `Accepted & reserved ${qty} ${freshListing.unit} | Condition: ${confirmedCondition} | Price: ${priceNum !== null ? `₹${priceNum}` : 'Quote'} (${basis}) | Fulfilment: ${fulfilmentOption} | Hold until: ${new Date(expiresAt).toLocaleString()}. ${confirmedTerms ? `Terms: ${confirmedTerms}` : ''}`.trim(),
        now
      );

      if (!enq.respondedAt) updateSupplierResponseMetrics(enq.supplierOrganisationId, firstRespSec);

      recordAuditEvent({
        actorUserId: req.auth.user.id,
        actorName: req.auth.user.name,
        actorOrganisationId: req.auth.organisation.id,
        entityType: 'Reservation',
        entityId: reservationId,
        action: 'STOCK_RESERVED_ON_ACCEPTANCE',
        beforeSummary: { reservedQuantity: freshListing.reservedQuantity, enquiryStatus: enq.status },
        afterSummary: { reservedQuantity: nextReserved, reservedQty: qty, expiresAt, enquiryStatus: 'Reserved' },
      });
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }

  notifyOrganisationUsers(enq.buyerOrganisationId, {
    type: 'enquiry_accepted_reserved',
    title: 'Enquiry Accepted & Stock Reserved',
    body: `${req.auth.organisation.displayName} confirmed ${qty} unit(s) and reserved stock for ${hours} hours. Exact pickup address is now disclosed.`,
    referenceType: 'Enquiry',
    referenceId: enq.id,
    isUrgent: enq.urgency === 'Urgent',
  });
  emitToOrganisation(enq.buyerOrganisationId, 'enquiry:updated', { enquiryId: enq.id, status: 'Reserved' });
  emitToOrganisation(enq.supplierOrganisationId, 'enquiry:updated', { enquiryId: enq.id, status: 'Reserved' });

  const updated = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enq.id);
  res.json({ enquiry: enrichEnquiry(updated, req.auth.organisation.id) });
});

// Supplier marks Ready for Pickup/Dispatch (FR-13)
router.post('/enquiries/:id/ready', requireAuth, (req, res) => {
  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });
  if (enq.supplierOrganisationId !== req.auth.organisation.id) {
    return res.status(403).json({ error: 'Only the supplier can mark ready for pickup/dispatch.' });
  }
  if (!['Reserved', 'Accepted'].includes(enq.status)) {
    return res.status(400).json({ error: `Cannot mark ready from status "${enq.status}".` });
  }

  const now = new Date().toISOString();
  const notes = String(req.body?.pickupDispatchNotes || 'Ready at supplier gate/dispatch counter.').trim();

  withTransaction(() => {
    db.prepare("UPDATE enquiries SET status = 'Ready for Pickup/Dispatch', updatedAt = ? WHERE id = ?").run(
      now,
      enq.id
    );
    db.prepare("UPDATE transactions SET fulfilmentStatus = 'Ready for Pickup/Dispatch', pickupDispatchNotes = ?, updatedAt = ? WHERE enquiryId = ?").run(
      notes,
      now,
      enq.id
    );
    db.prepare(`
      INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
      VALUES (?, ?, ?, ?, 'supplier', ?, 'fulfilment_update', ?)
    `).run(`msg_${crypto.randomUUID().slice(0, 10)}`, enq.id, req.auth.user.id, req.auth.organisation.id, `Ready for Pickup/Dispatch: ${notes}`, now);

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: req.auth.organisation.id,
      entityType: 'Enquiry',
      entityId: enq.id,
      action: 'MARKED_READY_FOR_PICKUP_DISPATCH',
      beforeSummary: { status: enq.status },
      afterSummary: { status: 'Ready for Pickup/Dispatch', notes },
    });
  });

  notifyOrganisationUsers(enq.buyerOrganisationId, {
    type: 'ready_for_pickup',
    title: 'Part Ready for Pickup / Dispatch',
    body: `${req.auth.organisation.displayName} marked your reserved order ready: ${notes}`,
    referenceType: 'Enquiry',
    referenceId: enq.id,
  });
  emitToOrganisation(enq.buyerOrganisationId, 'enquiry:updated', { enquiryId: enq.id, status: 'Ready for Pickup/Dispatch' });

  const updated = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enq.id);
  res.json({ enquiry: enrichEnquiry(updated, req.auth.organisation.id) });
});

// Buyer confirms receipt & completes transaction (Section 5.1, FR-13)
router.post('/enquiries/:id/complete', requireAuth, (req, res) => {
  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });
  if (enq.buyerOrganisationId !== req.auth.organisation.id) {
    return res.status(403).json({ error: 'Only the buyer can confirm receipt and complete this transaction.' });
  }
  if (!['Reserved', 'Accepted', 'Ready for Pickup/Dispatch'].includes(enq.status)) {
    return res.status(400).json({ error: `Cannot complete enquiry in status "${enq.status}".` });
  }

  const now = new Date().toISOString();
  const completionEvidence = String(req.body?.completionEvidence || 'Buyer confirmed physical receipt and inspection.').trim();

  withTransaction(() => {
    const activeResv = db
      .prepare("SELECT * FROM reservations WHERE enquiryId = ? AND status = 'Active'")
      .get(enq.id);

    if (activeResv) {
      db.prepare("UPDATE reservations SET status = 'Completed', releasedAt = ? WHERE id = ?").run(
        now,
        activeResv.id
      );
      const listing = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(activeResv.listingId);
      if (listing) {
        const nextQty = Math.max(0, (listing.quantity || 0) - activeResv.quantity);
        const nextReserved = Math.max(0, (listing.reservedQuantity || 0) - activeResv.quantity);
        db.prepare('UPDATE spare_part_listings SET quantity = ?, reservedQuantity = ?, updatedAt = ? WHERE id = ?').run(
          nextQty,
          nextReserved,
          now,
          listing.id
        );
      }
    }

    db.prepare("UPDATE enquiries SET status = 'Completed', updatedAt = ? WHERE id = ?").run(now, enq.id);
    db.prepare(`
      UPDATE transactions
      SET fulfilmentStatus = 'Completed', completionEvidence = ?, completedAt = ?, updatedAt = ?
      WHERE enquiryId = ?
    `).run(completionEvidence, now, now, enq.id);

    db.prepare('UPDATE organisations SET fulfilledCount = fulfilledCount + 1 WHERE id = ?').run(
      enq.supplierOrganisationId
    );

    if (enq.requestId) {
      db.prepare("UPDATE spare_part_requests SET status = 'Fulfilled', updatedAt = ? WHERE id = ?").run(
        now,
        enq.requestId
      );
    }

    db.prepare(`
      INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
      VALUES (?, ?, ?, ?, 'buyer', ?, 'fulfilment_update', ?)
    `).run(`msg_${crypto.randomUUID().slice(0, 10)}`, enq.id, req.auth.user.id, req.auth.organisation.id, `Transaction Completed: ${completionEvidence}`, now);

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: req.auth.organisation.id,
      entityType: 'Transaction',
      entityId: enq.id,
      action: 'TRANSACTION_COMPLETED',
      beforeSummary: { status: enq.status },
      afterSummary: { status: 'Completed', completionEvidence },
    });
  });

  notifyOrganisationUsers(enq.supplierOrganisationId, {
    type: 'transaction_completed',
    title: 'Transaction Marked Completed',
    body: `${req.auth.organisation.displayName} confirmed receipt and completed the transaction.`,
    referenceType: 'Enquiry',
    referenceId: enq.id,
  });
  emitToOrganisation(enq.supplierOrganisationId, 'enquiry:updated', { enquiryId: enq.id, status: 'Completed' });

  const updated = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enq.id);
  res.json({ enquiry: enrichEnquiry(updated, req.auth.organisation.id) });
});

// Cancel enquiry/reservation (FR-12, FR-13)
router.post('/enquiries/:id/cancel', requireAuth, (req, res) => {
  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });

  const orgId = req.auth.organisation.id;
  if (enq.buyerOrganisationId !== orgId && enq.supplierOrganisationId !== orgId && !req.auth.user.roles.includes('admin')) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  if (['Completed', 'Cancelled', 'Rejected'].includes(enq.status)) {
    return res.status(400).json({ error: `Enquiry is already "${enq.status}".` });
  }

  const now = new Date().toISOString();
  const reason = String(req.body?.reason || `Cancelled by ${req.auth.organisation.displayName}`).trim();

  withTransaction(() => {
    const activeResv = db
      .prepare("SELECT * FROM reservations WHERE enquiryId = ? AND status = 'Active'")
      .get(enq.id);

    if (activeResv) {
      db.prepare("UPDATE reservations SET status = 'Cancelled', cancelReason = ?, releasedAt = ? WHERE id = ?").run(
        reason,
        now,
        activeResv.id
      );
      const listing = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(activeResv.listingId);
      if (listing) {
        const nextReserved = Math.max(0, (listing.reservedQuantity || 0) - activeResv.quantity);
        db.prepare('UPDATE spare_part_listings SET reservedQuantity = ?, updatedAt = ? WHERE id = ?').run(
          nextReserved,
          now,
          listing.id
        );
      }
      recordAuditEvent({
        actorUserId: req.auth.user.id,
        actorName: req.auth.user.name,
        actorOrganisationId: orgId,
        entityType: 'Reservation',
        entityId: activeResv.id,
        action: 'RESERVATION_CANCELLED_RELEASED',
        beforeSummary: { status: 'Active', quantity: activeResv.quantity },
        afterSummary: { status: 'Cancelled', reason },
      });
    }

    db.prepare("UPDATE enquiries SET status = 'Cancelled', updatedAt = ? WHERE id = ?").run(now, enq.id);
    db.prepare("UPDATE transactions SET fulfilmentStatus = 'Cancelled', updatedAt = ? WHERE enquiryId = ?").run(
      now,
      enq.id
    );

    db.prepare(`
      INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, 'system', ?)
    `).run(
      `msg_${crypto.randomUUID().slice(0, 10)}`,
      enq.id,
      req.auth.user.id,
      orgId,
      orgId === enq.supplierOrganisationId ? 'supplier' : 'buyer',
      `Enquiry/Reservation Cancelled: ${reason}`,
      now
    );

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: orgId,
      entityType: 'Enquiry',
      entityId: enq.id,
      action: 'ENQUIRY_CANCELLED',
      beforeSummary: { status: enq.status },
      afterSummary: { status: 'Cancelled', reason },
    });
  });

  const partnerOrgId = orgId === enq.supplierOrganisationId ? enq.buyerOrganisationId : enq.supplierOrganisationId;
  notifyOrganisationUsers(partnerOrgId, {
    type: 'enquiry_cancelled',
    title: 'Enquiry / Reservation Cancelled',
    body: reason,
    referenceType: 'Enquiry',
    referenceId: enq.id,
  });
  emitToOrganisation(partnerOrgId, 'enquiry:updated', { enquiryId: enq.id, status: 'Cancelled' });

  const updated = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enq.id);
  res.json({ enquiry: enrichEnquiry(updated, orgId) });
});

// Raise dispute on transaction (FR-13, FR-14)
router.post('/enquiries/:id/dispute', requireAuth, (req, res) => {
  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });

  const orgId = req.auth.organisation.id;
  if (enq.buyerOrganisationId !== orgId && enq.supplierOrganisationId !== orgId) {
    return res.status(403).json({ error: 'Forbidden.' });
  }
  const { reason = 'Pricing / Terms Dispute', severity = 'High', description } = req.body || {};
  if (!description || !String(description).trim()) {
    return res.status(400).json({ error: 'Please describe the problem or dispute.' });
  }

  const now = new Date().toISOString();
  const reportId = `rpt_${crypto.randomUUID().slice(0, 10)}`;

  withTransaction(() => {
    db.prepare("UPDATE enquiries SET status = 'Disputed', updatedAt = ? WHERE id = ?").run(now, enq.id);
    db.prepare("UPDATE transactions SET fulfilmentStatus = 'Disputed', disputeStatus = 'Open', updatedAt = ? WHERE enquiryId = ?").run(
      now,
      enq.id
    );
    db.prepare(`
      INSERT INTO reports (id, reporterUserId, reporterOrganisationId, targetType, targetId, reason, severity, description, status, createdAt)
      VALUES (?, ?, ?, 'Transaction', ?, ?, ?, ?, 'Open', ?)
    `).run(reportId, req.auth.user.id, orgId, enq.id, reason, severity, String(description).trim(), now);

    db.prepare(`
      INSERT INTO enquiry_messages (id, enquiryId, senderUserId, senderOrganisationId, senderRole, body, messageType, createdAt)
      VALUES (?, ?, ?, ?, ?, ?, 'system', ?)
    `).run(
      `msg_${crypto.randomUUID().slice(0, 10)}`,
      enq.id,
      req.auth.user.id,
      orgId,
      orgId === enq.supplierOrganisationId ? 'supplier' : 'buyer',
      `Dispute Reported (${reason}): ${String(description).trim()}`,
      now
    );

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: orgId,
      entityType: 'Report',
      entityId: reportId,
      action: 'DISPUTE_REPORTED',
      afterSummary: { enquiryId: enq.id, reason, severity },
    });
  });

  const admins = db.prepare("SELECT DISTINCT organisationId FROM users WHERE roles LIKE '%admin%'").all();
  for (const adm of admins) {
    notifyOrganisationUsers(adm.organisationId, {
      type: 'admin_dispute',
      title: `Dispute Reported (${severity})`,
      body: `${req.auth.organisation.displayName} reported a dispute on enquiry ${enq.id}: ${reason}.`,
      referenceType: 'Report',
      referenceId: reportId,
      isUrgent: true,
    });
  }

  const updated = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(enq.id);
  res.json({ enquiry: enrichEnquiry(updated, orgId), reportId });
});

// Submit transaction-linked review (FR-14)
router.post('/enquiries/:id/review', requireAuth, (req, res) => {
  const enq = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!enq) return res.status(404).json({ error: 'Enquiry not found.' });
  if (enq.buyerOrganisationId !== req.auth.organisation.id) {
    return res.status(403).json({ error: 'Only the participating buyer can leave transaction feedback.' });
  }
  if (!['Completed', 'Ready for Pickup/Dispatch', 'Reserved'].includes(enq.status)) {
    return res.status(400).json({ error: 'Feedback can only be submitted after supplier acceptance or completion.' });
  }
  const existing = db.prepare('SELECT id FROM reviews WHERE enquiryId = ?').get(enq.id);
  if (existing) {
    return res.status(409).json({ error: 'Feedback has already been submitted for this transaction.' });
  }

  const txn = db.prepare('SELECT id FROM transactions WHERE enquiryId = ?').get(enq.id);
  if (!txn) return res.status(400).json({ error: 'No transaction record found.' });

  const clamp = (v) => Math.max(1, Math.min(5, Math.round(Number(v) || 5)));
  const rating = clamp(req.body?.rating);
  const matchUsefulness = clamp(req.body?.matchUsefulness ?? rating);
  const stockAccuracy = clamp(req.body?.stockAccuracy ?? rating);
  const conditionAccuracy = clamp(req.body?.conditionAccuracy ?? rating);
  const communicationScore = clamp(req.body?.communicationScore ?? rating);
  const comment = String(req.body?.comment || '').trim();
  const now = new Date().toISOString();
  const reviewId = `rev_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare(`
    INSERT INTO reviews (
      id, transactionId, enquiryId, listingId, buyerOrganisationId, supplierOrganisationId,
      createdByUserId, rating, matchUsefulness, stockAccuracy, conditionAccuracy, communicationScore, comment, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    reviewId,
    txn.id,
    enq.id,
    enq.listingId,
    enq.buyerOrganisationId,
    enq.supplierOrganisationId,
    req.auth.user.id,
    rating,
    matchUsefulness,
    stockAccuracy,
    conditionAccuracy,
    communicationScore,
    comment,
    now
  );

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Review',
    entityId: reviewId,
    action: 'TRANSACTION_REVIEW_SUBMITTED',
    afterSummary: { enquiryId: enq.id, rating, matchUsefulness, stockAccuracy },
  });

  const review = db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId);
  res.status(201).json({ review });
});

export default router;
