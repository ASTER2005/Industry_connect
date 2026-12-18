import crypto from 'node:crypto';
import express from 'express';
import { db, withTransaction, parseJson } from '../db.js';
import {
  PART_CATEGORIES,
  CATEGORY_CRITICAL_ATTRIBUTES,
  PART_CONDITIONS,
  PART_UNITS,
  PRICE_BASES,
  BUSINESS_TYPES,
  USER_ROLES,
  VERIFICATION_STATUSES,
  ENQUIRY_STATUSES,
  LISTING_STATUSES,
  PIN_COORDINATES,
  URGENCY_LEVELS,
  FULFILMENT_OPTIONS,
  SUPPORT_CATEGORIES,
  PLATFORM_SUPPORT_INFO,
} from '../constants.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  sanitizeUser,
  sanitizeOrganisation,
  requireAuth,
} from '../utils/auth.js';
import { resolvePinCoordinates } from '../utils/matching.js';
import { recordAuditEvent } from '../utils/audit.js';
import { notifyOrganisationUsers } from '../utils/notifications.js';

const router = express.Router();

router.get('/meta', (_req, res) => {
  res.json({
    realtimeSupported: !process.env.VERCEL,
    categories: PART_CATEGORIES,
    categoryCriticalAttributes: CATEGORY_CRITICAL_ATTRIBUTES,
    conditions: PART_CONDITIONS,
    units: PART_UNITS,
    priceBases: PRICE_BASES,
    businessTypes: BUSINESS_TYPES,
    userRoles: USER_ROLES,
    verificationStatuses: VERIFICATION_STATUSES,
    enquiryStatuses: ENQUIRY_STATUSES,
    listingStatuses: LISTING_STATUSES,
    urgencyLevels: URGENCY_LEVELS,
    fulfilmentOptions: FULFILMENT_OPTIONS,
    supportCategories: SUPPORT_CATEGORIES,
    platformSupportInfo: PLATFORM_SUPPORT_INFO,
    pinAreas: Object.entries(PIN_COORDINATES).map(([pinCode, info]) => ({
      pinCode,
      area: info.area,
      lat: info.lat,
      lng: info.lng,
    })),
  });
});

router.get('/auth/demo-accounts', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT u.name, u.email, u.roles, o.displayName AS orgName, o.businessType, o.verificationStatus, o.industrialArea
      FROM users u
      JOIN organisations o ON o.id = u.organisationId
      WHERE u.email IN (
        'buyer@apexprecision.in',
        'supplier@kaveribearings.in',
        'repairs@shaktielectro.in',
        'ops@bharathauto.in',
        'admin@missingsparepart.in'
      )
      ORDER BY u.createdAt ASC
    `)
    .all();

  res.json({
    demoPasswordHint: 'PilotDemo#2026',
    accounts: rows.map((r) => ({
      ...r,
      roles: parseJson(r.roles, []),
    })),
  });
});

router.post('/auth/register', (req, res) => {
  const {
    name,
    email,
    phone = '',
    password,
    legalName,
    displayName,
    businessType = 'Factory & Buyer',
    gstin = '',
    address = '',
    industrialArea = 'Peenya Industrial Area Phase 1-3',
    pinCode = '560058',
    operatingHours = 'Mon-Sat 09:00-18:00',
    capabilities = ['buyer'],
    roles,
  } = req.body || {};

  if (!name || !email || !password || !legalName) {
    return res.status(400).json({
      error: 'Name, email, password, and business legal name are required.',
    });
  }
  if (String(password).length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const now = new Date().toISOString();
  const orgId = `org_${crypto.randomUUID().slice(0, 10)}`;
  const userId = `usr_${crypto.randomUUID().slice(0, 10)}`;
  const coords = resolvePinCoordinates(pinCode) || PIN_COORDINATES['560058'];

  // Determine valid roles (never allow self-assigning admin!)
  const validSelfRoles = new Set(['buyer', 'factory_supplier', 'dealer', 'repair_shop']);
  let assignedRoles = Array.isArray(roles)
    ? roles.filter((r) => validSelfRoles.has(r))
    : [];

  if (assignedRoles.length === 0) {
    if (businessType === 'Industrial Dealer') assignedRoles = ['dealer'];
    else if (businessType === 'Repair Shop') assignedRoles = ['repair_shop'];
    else if (businessType === 'Factory') assignedRoles = ['buyer', 'factory_supplier'];
    else assignedRoles = ['buyer', 'factory_supplier'];
  }

  const orgCaps = new Set(Array.isArray(capabilities) ? capabilities : []);
  if (assignedRoles.includes('buyer')) orgCaps.add('buyer');
  if (assignedRoles.some((r) => ['factory_supplier', 'dealer', 'repair_shop'].includes(r))) {
    orgCaps.add('supplier');
  }

  const passwordHash = hashPassword(String(password));

  withTransaction(() => {
    db.prepare(`
      INSERT INTO organisations (
        id, legalName, displayName, businessType, gstin, contactPerson, email, phone,
        emailVerified, phoneVerified, address, industrialArea, pinCode, latitude, longitude,
        operatingHours, verificationStatus, capabilities, accountStatus, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, 'Unverified', ?, 'Active', ?, ?)
    `).run(
      orgId,
      String(legalName).trim(),
      String(displayName || legalName).trim(),
      BUSINESS_TYPES.includes(businessType) ? businessType : 'Factory & Buyer',
      String(gstin).trim().toUpperCase(),
      String(name).trim(),
      normalizedEmail,
      String(phone).trim(),
      String(address || `${industrialArea}, PIN ${pinCode}`).trim(),
      String(industrialArea || coords.area).trim(),
      String(pinCode).trim(),
      coords.lat,
      coords.lng,
      String(operatingHours).trim(),
      JSON.stringify([...orgCaps]),
      now,
      now
    );

    db.prepare(`
      INSERT INTO users (
        id, name, email, phone, passwordHash, accountStatus, roles, organisationId, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, 'Active', ?, ?, ?, ?)
    `).run(
      userId,
      String(name).trim(),
      normalizedEmail,
      String(phone).trim(),
      passwordHash,
      JSON.stringify(assignedRoles),
      orgId,
      now,
      now
    );

    recordAuditEvent({
      actorUserId: userId,
      actorName: String(name).trim(),
      actorOrganisationId: orgId,
      entityType: 'Organisation',
      entityId: orgId,
      action: 'ORGANISATION_REGISTERED',
      afterSummary: {
        legalName,
        businessType,
        roles: assignedRoles,
        verificationStatus: 'Unverified',
      },
    });
  });

  // Notify admins about new business registration
  const admins = db.prepare("SELECT id, organisationId FROM users WHERE roles LIKE '%admin%'").all();
  for (const adm of admins) {
    notifyOrganisationUsers(adm.organisationId, {
      type: 'admin_new_org',
      title: 'New Business Registered',
      body: `${displayName || legalName} (${businessType}) registered in ${industrialArea}.`,
      referenceType: 'Organisation',
      referenceId: orgId,
    });
  }

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const orgRow = db.prepare('SELECT * FROM organisations WHERE id = ?').get(orgId);
  const token = signToken(userRow);

  res.status(201).json({
    token,
    user: sanitizeUser(userRow),
    organisation: sanitizeOrganisation(orgRow, { includeExactAddress: true }),
  });
});

router.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
  if (!userRow || !verifyPassword(String(password), userRow.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const orgRow = db.prepare('SELECT * FROM organisations WHERE id = ?').get(userRow.organisationId);
  if (userRow.accountStatus === 'Suspended' || orgRow?.accountStatus === 'Suspended') {
    return res.status(403).json({ error: 'This account has been suspended by an administrator.' });
  }

  const token = signToken(userRow);
  res.json({
    token,
    user: sanitizeUser(userRow),
    organisation: sanitizeOrganisation(orgRow, { includeExactAddress: true }),
  });
});

router.post('/auth/forgot-password', (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'Email is required.' });

  const normalizedEmail = String(email).trim().toLowerCase();
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);

  // Return deterministic response; for MVP pilot testing also return demoResetToken when account exists
  if (!userRow) {
    return res.json({
      message: 'If an account matches that email, a credential reset token has been generated.',
    });
  }

  const rawToken = crypto.randomBytes(16).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  db.prepare('UPDATE users SET resetTokenHash = ?, resetTokenExpiresAt = ?, updatedAt = ? WHERE id = ?').run(
    tokenHash,
    expiresAt,
    new Date().toISOString(),
    userRow.id
  );

  recordAuditEvent({
    actorUserId: userRow.id,
    actorName: userRow.name,
    actorOrganisationId: userRow.organisationId,
    entityType: 'User',
    entityId: userRow.id,
    action: 'PASSWORD_RESET_REQUESTED',
  });

  res.json({
    message: 'Password reset token generated. Enter the token below to set a new password.',
    pilotResetToken: rawToken,
    expiresAt,
  });
});

router.post('/auth/reset-password', (req, res) => {
  const { email, token, newPassword } = req.body || {};
  if (!email || !token || !newPassword) {
    return res.status(400).json({ error: 'Email, reset token, and new password are required.' });
  }
  if (String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters.' });
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
  if (!userRow || !userRow.resetTokenHash || !userRow.resetTokenExpiresAt) {
    return res.status(400).json({ error: 'Invalid or expired reset token.' });
  }
  if (Date.parse(userRow.resetTokenExpiresAt) < Date.now()) {
    return res.status(400).json({ error: 'Reset token has expired. Request a new one.' });
  }
  const tokenHash = crypto.createHash('sha256').update(String(token).trim()).digest('hex');
  if (tokenHash !== userRow.resetTokenHash) {
    return res.status(400).json({ error: 'Invalid reset token.' });
  }

  const now = new Date().toISOString();
  db.prepare(
    'UPDATE users SET passwordHash = ?, resetTokenHash = NULL, resetTokenExpiresAt = NULL, updatedAt = ? WHERE id = ?'
  ).run(hashPassword(String(newPassword)), now, userRow.id);

  recordAuditEvent({
    actorUserId: userRow.id,
    actorName: userRow.name,
    actorOrganisationId: userRow.organisationId,
    entityType: 'User',
    entityId: userRow.id,
    action: 'PASSWORD_RESET_COMPLETED',
  });

  res.json({ message: 'Password updated successfully. You can now sign in.' });
});

router.get('/auth/me', requireAuth, (req, res) => {
  const unreadRow = db
    .prepare("SELECT COUNT(*) AS count FROM notifications WHERE recipientUserId = ? AND channel = 'in_app' AND readAt IS NULL")
    .get(req.auth.user.id);

  res.json({
    user: req.auth.user,
    organisation: req.auth.organisation,
    unreadNotifications: unreadRow?.count || 0,
  });
});

router.patch('/auth/preferences', requireAuth, (req, res) => {
  const current = req.auth.user.notificationPrefs;
  const next = {
    inApp: req.body?.inApp ?? current.inApp,
    email: req.body?.email ?? current.email,
    push: req.body?.push ?? current.push,
    urgentAlerts: req.body?.urgentAlerts ?? current.urgentAlerts,
  };
  const now = new Date().toISOString();
  db.prepare('UPDATE users SET notificationPrefs = ?, updatedAt = ? WHERE id = ?').run(
    JSON.stringify(next),
    now,
    req.auth.user.id
  );
  res.json({ notificationPrefs: next });
});

export default router;
