import { db, withTransaction } from '../db.js';
import { recordAuditEvent } from './audit.js';
import { notifyOrganisationUsers } from './notifications.js';
import { NO_RESPONSE_REMINDER_MINUTES } from '../constants.js';

export function expireOverdueReservations() {
  const now = new Date().toISOString();
  const overdue = db
    .prepare("SELECT * FROM reservations WHERE status = 'Active' AND expiresAt <= ?")
    .all(now);

  if (!overdue.length) return 0;

  let expiredCount = 0;
  for (const resv of overdue) {
    try {
      withTransaction(() => {
        const current = db.prepare('SELECT * FROM reservations WHERE id = ?').get(resv.id);
        if (!current || current.status !== 'Active') return;

        const listing = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(current.listingId);
        const enquiry = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(current.enquiryId);

        db.prepare(`
          UPDATE reservations
          SET status = 'Expired', cancelReason = 'Reservation window elapsed', releasedAt = ?
          WHERE id = ?
        `).run(now, current.id);

        if (listing) {
          const newReserved = Math.max(0, (listing.reservedQuantity || 0) - current.quantity);
          db.prepare('UPDATE spare_part_listings SET reservedQuantity = ?, updatedAt = ? WHERE id = ?').run(
            newReserved,
            now,
            listing.id
          );
          recordAuditEvent({
            actorUserId: 'system',
            actorName: 'Reservation Scheduler',
            actorOrganisationId: listing.supplierOrganisationId,
            entityType: 'Reservation',
            entityId: current.id,
            action: 'RESERVATION_EXPIRED',
            beforeSummary: { status: 'Active', reservedQuantity: listing.reservedQuantity },
            afterSummary: { status: 'Expired', reservedQuantity: newReserved },
          });
        }

        if (enquiry && ['Reserved', 'Accepted'].includes(enquiry.status)) {
          db.prepare("UPDATE enquiries SET status = 'Reservation Expired', updatedAt = ? WHERE id = ?").run(
            now,
            enquiry.id
          );
          db.prepare(`
            UPDATE transactions
            SET fulfilmentStatus = 'Cancelled', updatedAt = ?
            WHERE enquiryId = ? AND fulfilmentStatus IN ('Reserved', 'Pending')
          `).run(now, enquiry.id);

          notifyOrganisationUsers(enquiry.buyerOrganisationId, {
            type: 'reservation_expired',
            title: 'Stock Reservation Expired',
            body: `Your reservation of ${current.quantity} unit(s) has expired and the stock was released.`,
            referenceType: 'Enquiry',
            referenceId: enquiry.id,
          });
          notifyOrganisationUsers(enquiry.supplierOrganisationId, {
            type: 'reservation_expired',
            title: 'Reservation Released Automatically',
            body: `Reservation ${current.id} expired; ${current.quantity} unit(s) returned to available stock.`,
            referenceType: 'Enquiry',
            referenceId: enquiry.id,
          });
        }
        expiredCount++;
      });
    } catch (err) {
      console.error('Failed expiring reservation', resv.id, err);
    }
  }
  return expiredCount;
}

export function sendNoResponseReminders() {
  const cutoff = new Date(Date.now() - NO_RESPONSE_REMINDER_MINUTES * 60 * 1000).toISOString();
  const pending = db
    .prepare(`
      SELECT e.*, l.title AS listingTitle
      FROM enquiries e
      JOIN spare_part_listings l ON l.id = e.listingId
      WHERE e.status = 'Enquiry Sent'
        AND e.reminderSentAt IS NULL
        AND e.createdAt <= ?
    `)
    .all(cutoff);

  const now = new Date().toISOString();
  for (const enq of pending) {
    db.prepare('UPDATE enquiries SET reminderSentAt = ?, updatedAt = ? WHERE id = ?').run(now, now, enq.id);
    notifyOrganisationUsers(enq.supplierOrganisationId, {
      type: 'enquiry_reminder',
      title: `Reminder: ${enq.urgency} enquiry awaiting response`,
      body: `Enquiry for "${enq.listingTitle}" (${enq.requestedQuantity} units) has not received a response yet. Confirm stock & terms or request clarification.`,
      referenceType: 'Enquiry',
      referenceId: enq.id,
      isUrgent: enq.urgency === 'Urgent',
    });
    notifyOrganisationUsers(enq.buyerOrganisationId, {
      type: 'enquiry_no_response_alternate',
      title: 'Supplier reminder sent — explore alternate matches',
      body: `The supplier for "${enq.listingTitle}" has been reminded. We did not auto-accept; you may review other matching suppliers in Search.`,
      referenceType: 'Enquiry',
      referenceId: enq.id,
    });
    recordAuditEvent({
      actorUserId: 'system',
      actorName: 'Automation Engine',
      entityType: 'Enquiry',
      entityId: enq.id,
      action: 'NO_RESPONSE_REMINDER_SENT',
      afterSummary: { reminderSentAt: now },
    });
  }
  return pending.length;
}

export function markStaleListings() {
  const rows = db
    .prepare(`
      SELECT l.id, l.stockConfirmedAt, l.status, l.supplierOrganisationId, o.staleThresholdDays
      FROM spare_part_listings l
      JOIN organisations o ON o.id = l.supplierOrganisationId
      WHERE l.status = 'Active'
    `)
    .all();

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  let updated = 0;

  for (const row of rows) {
    const thresholdDays = row.staleThresholdDays || 7;
    const confirmedMs = Date.parse(row.stockConfirmedAt);
    if (Number.isNaN(confirmedMs) || (now - confirmedMs) / (1000 * 60 * 60 * 24) > thresholdDays) {
      db.prepare("UPDATE spare_part_listings SET status = 'Needs Reconfirmation', updatedAt = ? WHERE id = ?").run(
        nowIso,
        row.id
      );
      updated++;
    }
  }
  return updated;
}
