import crypto from 'node:crypto';
import express from 'express';
import { db, parseJson } from '../db.js';
import { BUSINESS_TYPES, PIN_COORDINATES } from '../constants.js';
import { requireAuth, sanitizeOrganisation, sanitizeUser, hashPassword, parseContactSettings } from '../utils/auth.js';
import { resolvePinCoordinates } from '../utils/matching.js';
import { recordAuditEvent } from '../utils/audit.js';
import { notifyOrganisationUsers } from '../utils/notifications.js';

const router = express.Router();

router.get('/organisations/me', requireAuth, (req, res) => {
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(req.auth.organisation.id);
  const evidence = db
    .prepare('SELECT * FROM evidence_documents WHERE ownerOrganisationId = ? AND listingId IS NULL ORDER BY createdAt DESC')
    .all(org.id);
  const members = db
    .prepare('SELECT * FROM users WHERE organisationId = ? ORDER BY createdAt ASC')
    .all(org.id)
    .map(sanitizeUser);

  res.json({
    organisation: sanitizeOrganisation(org, { includeExactAddress: true }),
    evidenceDocuments: evidence,
    members,
  });
});

router.patch('/organisations/me', requireAuth, (req, res) => {
  const orgId = req.auth.organisation.id;
  const before = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId);
  if (!before) return res.status(404).json({ error: 'Organisation not found.' });

  const {
    legalName = before.legalName,
    displayName = before.displayName,
    businessType = before.businessType,
    gstin = before.gstin,
    contactPerson = before.contactPerson,
    email = before.email,
    phone = before.phone,
    address = before.address,
    industrialArea = before.industrialArea,
    pinCode = before.pinCode,
    operatingHours = before.operatingHours,
    capabilities,
    staleThresholdDays = before.staleThresholdDays,
    contactSettings,
  } = req.body || {};

  const prevContactSettings = parseContactSettings(before.contactSettings);
  const nextContactSettings =
    contactSettings && typeof contactSettings === 'object'
      ? {
          allowCall: Boolean(contactSettings.allowCall),
          allowEmail: Boolean(contactSettings.allowEmail),
          allowWhatsApp: Boolean(contactSettings.allowWhatsApp),
          whatsappNumber: String(contactSettings.whatsappNumber || '').trim(),
          revealContactBeforeAcceptance: Boolean(contactSettings.revealContactBeforeAcceptance),
          approveDirectionsBeforeAcceptance: Boolean(contactSettings.approveDirectionsBeforeAcceptance),
          approvedDestinationAddress: String(contactSettings.approvedDestinationAddress || '').trim(),
        }
      : prevContactSettings;

  const coords = resolvePinCoordinates(pinCode) || {
    area: industrialArea,
    lat: before.latitude || PIN_COORDINATES['560058'].lat,
    lng: before.longitude || PIN_COORDINATES['560058'].lng,
  };

  const validCaps = Array.isArray(capabilities)
    ? capabilities.filter((c) => ['buyer', 'supplier'].includes(c))
    : parseJson(before.capabilities, ['buyer']);

  const now = new Date().toISOString();

  db.prepare(`
    UPDATE organisations SET
      legalName = ?, displayName = ?, businessType = ?, gstin = ?,
      contactPerson = ?, email = ?, phone = ?, address = ?,
      industrialArea = ?, pinCode = ?, latitude = ?, longitude = ?,
      operatingHours = ?, capabilities = ?, staleThresholdDays = ?, contactSettings = ?, updatedAt = ?
    WHERE id = ?
  `).run(
    String(legalName).trim(),
    String(displayName).trim(),
    BUSINESS_TYPES.includes(businessType) ? businessType : before.businessType,
    String(gstin).trim().toUpperCase(),
    String(contactPerson).trim(),
    String(email).trim().toLowerCase(),
    String(phone).trim(),
    String(address).trim(),
    String(industrialArea || coords.area).trim(),
    String(pinCode).trim(),
    coords.lat,
    coords.lng,
    String(operatingHours).trim(),
    JSON.stringify(validCaps.length ? validCaps : ['buyer']),
    Math.max(1, Math.min(90, Number(staleThresholdDays) || 7)),
    JSON.stringify(nextContactSettings),
    now,
    orgId
  );

  // Sync dual-capability roles on current user if organisation enables both buyer and supplier
  const userRoles = new Set(req.auth.user.roles);
  if (validCaps.includes('buyer')) userRoles.add('buyer');
  if (validCaps.includes('supplier')) {
    if (![...userRoles].some((r) => ['factory_supplier', 'dealer', 'repair_shop'].includes(r))) {
      const roleForType =
        businessType === 'Industrial Dealer'
          ? 'dealer'
          : businessType === 'Repair Shop'
          ? 'repair_shop'
          : 'factory_supplier';
      userRoles.add(roleForType);
    }
  }
  db.prepare('UPDATE users SET roles = ?, updatedAt = ? WHERE id = ?').run(
    JSON.stringify([...userRoles]),
    now,
    req.auth.user.id
  );

  const after = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: orgId,
    entityType: 'Organisation',
    entityId: orgId,
    action: 'BUSINESS_PROFILE_UPDATED',
    beforeSummary: {
      displayName: before.displayName,
      businessType: before.businessType,
      pinCode: before.pinCode,
      capabilities: parseJson(before.capabilities, []),
    },
    afterSummary: {
      displayName: after.displayName,
      businessType: after.businessType,
      pinCode: after.pinCode,
      capabilities: parseJson(after.capabilities, []),
    },
  });

  res.json({
    organisation: sanitizeOrganisation(after, { includeExactAddress: true }),
    roles: [...userRoles],
  });
});

router.post('/organisations/me/verify-contact', requireAuth, (req, res) => {
  const { channel } = req.body || {};
  if (!['email', 'phone'].includes(channel)) {
    return res.status(400).json({ error: 'Channel must be email or phone.' });
  }
  const now = new Date().toISOString();
  const col = channel === 'email' ? 'emailVerified' : 'phoneVerified';
  db.prepare(`UPDATE organisations SET ${col} = 1, updatedAt = ? WHERE id = ?`).run(
    now,
    req.auth.organisation.id
  );

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'Organisation',
    entityId: req.auth.organisation.id,
    action: `CONTACT_${channel.toUpperCase()}_VERIFIED`,
  });

  const updated = db.prepare('SELECT * FROM organisations WHERE id = ?').get(req.auth.organisation.id);
  res.json({ organisation: sanitizeOrganisation(updated, { includeExactAddress: true }) });
});

router.post('/organisations/me/submit-verification', requireAuth, (req, res) => {
  const orgId = req.auth.organisation.id;
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId);
  const now = new Date().toISOString();

  db.prepare("UPDATE organisations SET verificationStatus = 'Under Review', updatedAt = ? WHERE id = ?").run(
    now,
    orgId
  );

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: orgId,
    entityType: 'Organisation',
    entityId: orgId,
    action: 'VERIFICATION_SUBMITTED',
    beforeSummary: { verificationStatus: org.verificationStatus },
    afterSummary: { verificationStatus: 'Under Review' },
  });

  const admins = db.prepare("SELECT DISTINCT organisationId FROM users WHERE roles LIKE '%admin%'").all();
  for (const adm of admins) {
    notifyOrganisationUsers(adm.organisationId, {
      type: 'verification_submitted',
      title: 'Verification Request Submitted',
      body: `${org.displayName} submitted business documents for verification review.`,
      referenceType: 'Organisation',
      referenceId: orgId,
    });
  }

  const updated = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId);
  res.json({ organisation: sanitizeOrganisation(updated, { includeExactAddress: true }) });
});

router.post('/organisations/me/members', requireAuth, (req, res) => {
  const { name, email, phone = '', password, roles = ['buyer'] } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and temporary password are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail)) {
    return res.status(409).json({ error: 'Email already registered.' });
  }
  const allowed = new Set(['buyer', 'factory_supplier', 'dealer', 'repair_shop']);
  const safeRoles = Array.isArray(roles) ? roles.filter((r) => allowed.has(r)) : ['buyer'];
  if (!safeRoles.length) safeRoles.push('buyer');

  const now = new Date().toISOString();
  const id = `usr_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(`
    INSERT INTO users (id, name, email, phone, passwordHash, accountStatus, roles, organisationId, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?)
  `).run(id, name.trim(), normalizedEmail, phone.trim(), hashPassword(String(password)), JSON.stringify(safeRoles), req.auth.organisation.id, now, now);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'User',
    entityId: id,
    action: 'ORG_MEMBER_ADDED',
    afterSummary: { email: normalizedEmail, roles: safeRoles },
  });

  const member = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  res.status(201).json({ member: sanitizeUser(member) });
});

router.patch('/organisations/me/members/:userId', requireAuth, (req, res) => {
  const target = db
    .prepare('SELECT * FROM users WHERE id = ? AND organisationId = ?')
    .get(req.params.userId, req.auth.organisation.id);
  if (!target) return res.status(404).json({ error: 'Organisation member not found.' });

  const allowed = new Set(['buyer', 'factory_supplier', 'dealer', 'repair_shop']);
  if (target.roles.includes('"admin"')) allowed.add('admin');

  const nextRoles = Array.isArray(req.body?.roles)
    ? req.body.roles.filter((r) => allowed.has(r))
    : parseJson(target.roles, ['buyer']);
  if (!nextRoles.length) {
    return res.status(400).json({ error: 'At least one valid role is required.' });
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET roles = ?, updatedAt = ? WHERE id = ?').run(
    JSON.stringify(nextRoles),
    now,
    target.id
  );

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'User',
    entityId: target.id,
    action: 'ORG_MEMBER_ROLES_UPDATED',
    beforeSummary: { roles: parseJson(target.roles, []) },
    afterSummary: { roles: nextRoles },
  });

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(target.id);
  res.json({ member: sanitizeUser(updated) });
});

router.get('/organisations/:id', requireAuth, (req, res) => {
  const org = db.prepare('SELECT * FROM organisations WHERE id = ?').get(req.params.id);
  if (!org) return res.status(404).json({ error: 'Organisation not found.' });

  const isOwn = req.auth.organisation.id === org.id;
  const isAdmin = req.auth.user.roles.includes('admin');
  const disclosedEnquiry = db
    .prepare(`
      SELECT id FROM enquiries
      WHERE addressDisclosed = 1
        AND ((buyerOrganisationId = ? AND supplierOrganisationId = ?)
          OR (supplierOrganisationId = ? AND buyerOrganisationId = ?))
      LIMIT 1
    `)
    .get(req.auth.organisation.id, org.id, req.auth.organisation.id, org.id);

  const includeExactAddress = isOwn || isAdmin || Boolean(disclosedEnquiry);
  const reviews = db
    .prepare(`
      SELECT r.*, o.displayName AS buyerName
      FROM reviews r
      JOIN organisations o ON o.id = r.buyerOrganisationId
      WHERE r.supplierOrganisationId = ?
      ORDER BY r.createdAt DESC
      LIMIT 10
    `)
    .all(org.id);

  res.json({
    organisation: sanitizeOrganisation(org, { includeExactAddress }),
    addressProtected: !includeExactAddress,
    reviews,
  });
});

export default router;
