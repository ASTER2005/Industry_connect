import crypto from 'node:crypto';
import express from 'express';
import { db, parseJson, withTransaction } from '../db.js';
import { VERIFICATION_STATUSES } from '../constants.js';
import { requireAuth, requireRole, sanitizeOrganisation } from '../utils/auth.js';
import { recordAuditEvent } from '../utils/audit.js';
import { notifyOrganisationUsers } from '../utils/notifications.js';
import { expireOverdueReservations, markStaleListings, sendNoResponseReminders } from '../utils/reservations.js';

const router = express.Router();

// Any authenticated user can report a listing, organisation, or transaction (FR-14, Section 8.2)
router.post('/reports', requireAuth, (req, res) => {
  const { targetType, targetId, reason, severity = 'Medium', description } = req.body || {};
  if (!['Listing', 'Organisation', 'Transaction'].includes(targetType) || !targetId || !reason || !description) {
    return res.status(400).json({ error: 'targetType, targetId, reason, and description are required.' });
  }

  const now = new Date().toISOString();
  const id = `rpt_${crypto.randomUUID().slice(0, 10)}`;

  db.prepare(`
    INSERT INTO reports (
      id, reporterUserId, reporterOrganisationId, targetType, targetId, reason, severity, description, status, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?)
  `).run(
    id,
    req.auth.user.id,
    req.auth.organisation.id,
    targetType,
    String(targetId).trim(),
    String(reason).trim(),
    ['Low', 'Medium', 'High', 'Critical'].includes(severity) ? severity : 'Medium',
    String(description).trim(),
    now
  );

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Report',
    entityId: id,
    action: 'REPORT_SUBMITTED',
    afterSummary: { targetType, targetId, reason, severity },
  });

  const admins = db.prepare("SELECT DISTINCT organisationId FROM users WHERE roles LIKE '%admin%'").all();
  for (const adm of admins) {
    notifyOrganisationUsers(adm.organisationId, {
      type: 'admin_report_submitted',
      title: `New ${severity} Report (${targetType})`,
      body: `${req.auth.organisation.displayName} reported ${targetType} ${targetId} for "${reason}".`,
      referenceType: 'Report',
      referenceId: id,
      isUrgent: severity === 'Critical' || severity === 'High',
    });
  }

  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
  res.status(201).json({ report });
});

// Admin Overview & Pilot Success Metrics (FR-15, Section 13)
router.get('/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
  expireOverdueReservations();

  const totalOrgs = db.prepare('SELECT COUNT(*) AS c FROM organisations').get().c;
  const verifiedOrgs = db.prepare("SELECT COUNT(*) AS c FROM organisations WHERE verificationStatus = 'Verified'").get().c;
  const pendingVerifications = db.prepare("SELECT COUNT(*) AS c FROM organisations WHERE verificationStatus IN ('Under Review', 'Unverified')").get().c;
  const activeListings = db.prepare("SELECT COUNT(*) AS c FROM spare_part_listings WHERE status = 'Active'").get().c;
  const staleListings = db.prepare("SELECT COUNT(*) AS c FROM spare_part_listings WHERE status = 'Needs Reconfirmation'").get().c;
  const openReports = db.prepare("SELECT COUNT(*) AS c FROM reports WHERE status IN ('Open', 'Under Review')").get().c;
  const openSupportTickets = db.prepare("SELECT COUNT(*) AS c FROM support_tickets WHERE status IN ('Open', 'In Progress')").get().c;
  const totalRequests = db.prepare('SELECT COUNT(*) AS c FROM spare_part_requests').get().c;
  const fulfilledRequests = db.prepare("SELECT COUNT(*) AS c FROM spare_part_requests WHERE status = 'Fulfilled'").get().c;
  const totalEnquiries = db.prepare('SELECT COUNT(*) AS c FROM enquiries').get().c;
  const completedEnquiries = db.prepare("SELECT COUNT(*) AS c FROM enquiries WHERE status = 'Completed'").get().c;
  const activeReservations = db.prepare("SELECT COUNT(*) AS c FROM reservations WHERE status = 'Active'").get().c;

  const avgRespRow = db
    .prepare('SELECT AVG(firstResponseSeconds) AS avgSec FROM enquiries WHERE firstResponseSeconds IS NOT NULL')
    .get();
  const avgReviewRow = db
    .prepare('SELECT AVG(matchUsefulness) AS avgMatch, AVG(stockAccuracy) AS avgStock, COUNT(*) AS count FROM reviews')
    .get();

  const activeSuppliersWithRecentConfirm = db
    .prepare(`
      SELECT COUNT(DISTINCT supplierOrganisationId) AS c
      FROM spare_part_listings
      WHERE status = 'Active'
        AND julianday('now') - julianday(stockConfirmedAt) <= 7
    `)
    .get().c;

  const repeatOrgs = db
    .prepare(`
      SELECT COUNT(*) AS c FROM (
        SELECT buyerOrganisationId AS orgId, COUNT(*) AS cnt FROM enquiries GROUP BY buyerOrganisationId
        UNION ALL
        SELECT supplierOrganisationId AS orgId, COUNT(*) AS cnt FROM enquiries GROUP BY supplierOrganisationId
      ) WHERE cnt >= 2
    `)
    .get().c;

  res.json({
    counts: {
      totalOrgs,
      verifiedOrgs,
      pendingVerifications,
      activeListings,
      staleListings,
      openReports,
      openSupportTickets,
      totalRequests,
      fulfilledRequests,
      totalEnquiries,
      completedEnquiries,
      activeReservations,
    },
    pilotMetrics: {
      avgSupplierResponseMinutes: avgRespRow?.avgSec ? Math.round((avgRespRow.avgSec / 60) * 10) / 10 : null,
      requestFulfilmentRatePct: totalRequests > 0 ? Math.round((fulfilledRequests / totalRequests) * 100) : 0,
      enquiryCompletionRatePct: totalEnquiries > 0 ? Math.round((completedEnquiries / totalEnquiries) * 100) : 0,
      stockFreshnessRatePct:
        activeListings + staleListings > 0
          ? Math.round((activeListings / (activeListings + staleListings)) * 100)
          : 100,
      matchUsefulnessAvg: avgReviewRow?.avgMatch ? Math.round(avgReviewRow.avgMatch * 10) / 10 : null,
      stockAccuracyReviewAvg: avgReviewRow?.avgStock ? Math.round(avgReviewRow.avgStock * 10) / 10 : null,
      reviewCount: avgReviewRow?.count || 0,
      activeSupplierParticipation: activeSuppliersWithRecentConfirm,
      repeatUsageCount: repeatOrgs,
    },
  });
});

// Admin verification queue (FR-03, FR-15)
router.get('/admin/verifications', requireAuth, requireRole('admin'), (_req, res) => {
  const orgs = db
    .prepare('SELECT * FROM organisations ORDER BY CASE verificationStatus WHEN "Under Review" THEN 0 WHEN "Unverified" THEN 1 WHEN "Rejected" THEN 2 ELSE 3 END, updatedAt DESC')
    .all()
    .map((o) => sanitizeOrganisation(o, { includeExactAddress: true }));

  const docs = db.prepare('SELECT * FROM evidence_documents ORDER BY createdAt DESC').all();
  const docsByOrg = new Map();
  for (const d of docs) {
    if (!docsByOrg.has(d.ownerOrganisationId)) docsByOrg.set(d.ownerOrganisationId, []);
    docsByOrg.get(d.ownerOrganisationId).push(d);
  }

  res.json({
    organisations: orgs.map((o) => ({
      ...o,
      evidenceDocuments: docsByOrg.get(o.id) || [],
    })),
  });
});

router.post('/admin/verifications/:orgId', requireAuth, requireRole('admin'), (req, res) => {
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(req.params.orgId);
  if (!org) return res.status(404).json({ error: 'Organisation not found.' });

  const { verificationStatus, verificationScope = '', verificationNotes = '' } = req.body || {};
  if (!VERIFICATION_STATUSES.includes(verificationStatus)) {
    return res.status(400).json({ error: 'Invalid verification status.' });
  }

  const now = new Date().toISOString();
  const verifiedAt = verificationStatus === 'Verified' ? now : null;
  const verifiedBy = verificationStatus === 'Verified' ? req.auth.user.name : null;

  withTransaction(() => {
    db.prepare(`
      UPDATE organisations
      SET verificationStatus = ?, verificationScope = ?, verificationNotes = ?,
          verifiedAt = ?, verifiedBy = ?, updatedAt = ?
      WHERE id = ?
    `).run(
      verificationStatus,
      String(verificationScope || '').trim(),
      String(verificationNotes || '').trim(),
      verifiedAt,
      verifiedBy,
      now,
      org.id
    );

    if (verificationStatus === 'Verified') {
      db.prepare(`
        UPDATE evidence_documents
        SET reviewStatus = 'Approved', reviewedBy = ?, reviewedAt = ?
        WHERE ownerOrganisationId = ? AND listingId IS NULL AND reviewStatus = 'Pending'
      `).run(req.auth.user.name, now, org.id);
    }

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: req.auth.organisation.id,
      entityType: 'Organisation',
      entityId: org.id,
      action: 'ORGANISATION_VERIFICATION_UPDATED',
      beforeSummary: { verificationStatus: org.verificationStatus, verificationScope: org.verificationScope },
      afterSummary: { verificationStatus, verificationScope, verificationNotes },
    });
  });

  notifyOrganisationUsers(org.id, {
    type: 'verification_updated',
    title: `Business Verification: ${verificationStatus}`,
    body: verificationNotes || `Your business verification status is now "${verificationStatus}".`,
    referenceType: 'Organisation',
    referenceId: org.id,
  });

  const updated = db.prepare('SELECT * FROM organisations WHERE id = ?').get(org.id);
  res.json({ organisation: sanitizeOrganisation(updated, { includeExactAddress: true }) });
});

router.post('/admin/evidence/:docId/review', requireAuth, requireRole('admin'), (req, res) => {
  const doc = db.prepare('SELECT * FROM evidence_documents WHERE id = ?').get(req.params.docId);
  if (!doc) return res.status(404).json({ error: 'Evidence document not found.' });

  const { reviewStatus, reviewNotes = '' } = req.body || {};
  if (!['Approved', 'Rejected', 'Pending'].includes(reviewStatus)) {
    return res.status(400).json({ error: 'Invalid reviewStatus.' });
  }
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE evidence_documents SET reviewStatus = ?, reviewNotes = ?, reviewedBy = ?, reviewedAt = ? WHERE id = ?
  `).run(reviewStatus, String(reviewNotes).trim(), req.auth.user.name, now, doc.id);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'EvidenceDocument',
    entityId: doc.id,
    action: 'EVIDENCE_REVIEWED',
    beforeSummary: { reviewStatus: doc.reviewStatus },
    afterSummary: { reviewStatus, reviewNotes },
  });

  const updated = db.prepare('SELECT * FROM evidence_documents WHERE id = ?').get(doc.id);
  res.json({ evidence: updated });
});

// Admin reports & moderation (FR-14, FR-15)
router.get('/admin/reports', requireAuth, requireRole('admin'), (_req, res) => {
  const rows = db
    .prepare(`
      SELECT r.*, o.displayName AS reporterOrgName, u.name AS reporterName
      FROM reports r
      JOIN organisations o ON o.id = r.reporterOrganisationId
      JOIN users u ON u.id = r.reporterUserId
      ORDER BY CASE r.status WHEN 'Open' THEN 0 WHEN 'Under Review' THEN 1 ELSE 2 END, r.createdAt DESC
    `)
    .all();
  res.json({ reports: rows });
});

router.post('/admin/reports/:id/resolve', requireAuth, requireRole('admin'), (req, res) => {
  const report = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Report not found.' });

  const {
    status = 'Action Taken',
    resolutionNotes = '',
    moderateListing = false,
    suspendOrg = false,
  } = req.body || {};

  if (!['Under Review', 'Action Taken', 'Dismissed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid report resolution status.' });
  }

  const now = new Date().toISOString();
  withTransaction(() => {
    db.prepare(`
      UPDATE reports SET status = ?, resolutionNotes = ?, resolvedBy = ?, resolvedAt = ? WHERE id = ?
    `).run(status, String(resolutionNotes).trim(), req.auth.user.name, now, report.id);

    if (moderateListing && report.targetType === 'Listing') {
      db.prepare("UPDATE spare_part_listings SET status = 'Moderated', updatedAt = ? WHERE id = ?").run(
        now,
        report.targetId
      );
      recordAuditEvent({
        actorUserId: req.auth.user.id,
        actorName: req.auth.user.name,
        actorOrganisationId: req.auth.organisation.id,
        entityType: 'Listing',
        entityId: report.targetId,
        action: 'LISTING_MODERATED',
        afterSummary: { status: 'Moderated', reportId: report.id },
      });
    }

    if (suspendOrg) {
      let orgIdToSuspend = report.targetType === 'Organisation' ? report.targetId : null;
      if (!orgIdToSuspend && report.targetType === 'Listing') {
        const l = db.prepare('SELECT supplierOrganisationId FROM spare_part_listings WHERE id = ?').get(report.targetId);
        orgIdToSuspend = l?.supplierOrganisationId;
      }
      if (orgIdToSuspend) {
        db.prepare("UPDATE organisations SET accountStatus = 'Suspended', updatedAt = ? WHERE id = ?").run(
          now,
          orgIdToSuspend
        );
        db.prepare("UPDATE users SET accountStatus = 'Suspended', updatedAt = ? WHERE organisationId = ?").run(
          now,
          orgIdToSuspend
        );
        recordAuditEvent({
          actorUserId: req.auth.user.id,
          actorName: req.auth.user.name,
          actorOrganisationId: req.auth.organisation.id,
          entityType: 'Organisation',
          entityId: orgIdToSuspend,
          action: 'ACCOUNT_SUSPENDED_FROM_REPORT',
          afterSummary: { accountStatus: 'Suspended', reportId: report.id },
        });
      }
    }

    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: req.auth.organisation.id,
      entityType: 'Report',
      entityId: report.id,
      action: 'REPORT_RESOLVED',
      beforeSummary: { status: report.status },
      afterSummary: { status, resolutionNotes, moderateListing, suspendOrg },
    });
  });

  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(report.id);
  res.json({ report: updated });
});

router.get('/admin/accounts', requireAuth, requireRole('admin'), (_req, res) => {
  const orgs = db.prepare('SELECT * FROM organisations ORDER BY createdAt DESC').all();
  const users = db.prepare('SELECT id, name, email, phone, accountStatus, roles, organisationId, createdAt FROM users').all();
  const usersByOrg = new Map();
  for (const u of users) {
    if (!usersByOrg.has(u.organisationId)) usersByOrg.set(u.organisationId, []);
    usersByOrg.get(u.organisationId).push({ ...u, roles: parseJson(u.roles, []) });
  }
  res.json({
    accounts: orgs.map((o) => ({
      ...sanitizeOrganisation(o, { includeExactAddress: true }),
      users: usersByOrg.get(o.id) || [],
    })),
  });
});

router.patch('/admin/accounts/:orgId/status', requireAuth, requireRole('admin'), (req, res) => {
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(req.params.orgId);
  if (!org) return res.status(404).json({ error: 'Organisation not found.' });
  const { accountStatus } = req.body || {};
  if (!['Active', 'Restricted', 'Suspended'].includes(accountStatus)) {
    return res.status(400).json({ error: 'Invalid accountStatus.' });
  }
  if (org.id === req.auth.organisation.id && accountStatus === 'Suspended') {
    return res.status(400).json({ error: 'Cannot suspend your own admin organisation.' });
  }

  const now = new Date().toISOString();
  withTransaction(() => {
    db.prepare('UPDATE organisations SET accountStatus = ?, updatedAt = ? WHERE id = ?').run(accountStatus, now, org.id);
    db.prepare('UPDATE users SET accountStatus = ?, updatedAt = ? WHERE organisationId = ?').run(
      accountStatus,
      now,
      org.id
    );
    recordAuditEvent({
      actorUserId: req.auth.user.id,
      actorName: req.auth.user.name,
      actorOrganisationId: req.auth.organisation.id,
      entityType: 'Organisation',
      entityId: org.id,
      action: 'ORGANISATION_ACCOUNT_STATUS_CHANGED',
      beforeSummary: { accountStatus: org.accountStatus },
      afterSummary: { accountStatus },
    });
  });

  res.json({ ok: true, accountStatus });
});

router.get('/admin/listings', requireAuth, requireRole('admin'), (_req, res) => {
  const listings = db
    .prepare(`
      SELECT l.*, o.displayName AS supplierName, o.verificationStatus AS supplierVerificationStatus
      FROM spare_part_listings l
      JOIN organisations o ON o.id = l.supplierOrganisationId
      ORDER BY l.updatedAt DESC
    `)
    .all();
  res.json({ listings });
});

router.patch('/admin/listings/:id/moderate', requireAuth, requireRole('admin'), (req, res) => {
  const listing = db.prepare('SELECT * FROM spare_part_listings WHERE id = ?').get(req.params.id);
  if (!listing) return res.status(404).json({ error: 'Listing not found.' });
  const { status } = req.body || {};
  if (!['Active', 'Paused', 'Archived', 'Moderated'].includes(status)) {
    return res.status(400).json({ error: 'Invalid listing status.' });
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE spare_part_listings SET status = ?, updatedAt = ? WHERE id = ?').run(status, now, listing.id);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Listing',
    entityId: listing.id,
    action: 'ADMIN_LISTING_MODERATED',
    beforeSummary: { status: listing.status },
    afterSummary: { status },
  });

  notifyOrganisationUsers(listing.supplierOrganisationId, {
    type: 'listing_moderated',
    title: `Listing Status Changed: ${status}`,
    body: `An administrator updated listing "${listing.title}" status to "${status}".`,
    referenceType: 'Listing',
    referenceId: listing.id,
  });

  res.json({ ok: true, status });
});

router.get('/admin/audit-events', requireAuth, requireRole('admin'), (req, res) => {
  const { entityType = '', limit = '100' } = req.query;
  const maxLimit = Math.min(300, Math.max(10, Number(limit) || 100));
  const rows = entityType
    ? db
        .prepare('SELECT * FROM audit_events WHERE entityType = ? ORDER BY timestamp DESC LIMIT ?')
        .all(entityType, maxLimit)
    : db.prepare('SELECT * FROM audit_events ORDER BY timestamp DESC LIMIT ?').all(maxLimit);

  res.json({
    events: rows.map((e) => ({
      ...e,
      beforeSummary: parseJson(e.beforeSummary, {}),
      afterSummary: parseJson(e.afterSummary, {}),
    })),
  });
});

// Trigger background maintenance jobs manually for admin demo/testing
router.post('/admin/run-automations', requireAuth, requireRole('admin'), (_req, res) => {
  const expiredReservations = expireOverdueReservations();
  const remindersSent = sendNoResponseReminders();
  const staleMarked = markStaleListings();
  res.json({ expiredReservations, remindersSent, staleMarked });
});

export default router;
