import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { db, parseJson } from '../db.js';

const JWT_SECRET = process.env.MSP_JWT_SECRET || 'msp-dev-secret-change-in-production-2026';
const JWT_EXPIRES_IN = '7d';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      organisationId: user.organisationId,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    accountStatus: row.accountStatus,
    roles: parseJson(row.roles, []),
    organisationId: row.organisationId,
    notificationPrefs: parseJson(row.notificationPrefs, {
      inApp: true,
      email: true,
      push: false,
      urgentAlerts: true,
    }),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export const DEFAULT_CONTACT_SETTINGS = {
  allowCall: false,
  allowEmail: false,
  allowWhatsApp: false,
  whatsappNumber: '',
  revealContactBeforeAcceptance: false,
  approveDirectionsBeforeAcceptance: false,
  approvedDestinationAddress: '',
};

export function parseContactSettings(raw) {
  const parsed = parseJson(raw, {});
  return {
    ...DEFAULT_CONTACT_SETTINGS,
    ...(typeof parsed === 'object' && parsed !== null ? parsed : {}),
  };
}

export function buildSupplierDisclosure(orgRow, { includeExactAddress = false } = {}) {
  if (!orgRow) return { optionalContactChannels: null, locationDirections: null };
  const cs = parseContactSettings(orgRow.contactSettings);
  const canShowContact = includeExactAddress || Boolean(cs.revealContactBeforeAcceptance);
  const phoneDigits = String(cs.whatsappNumber || orgRow.phone || '').replace(/[^\d]/g, '');

  const optionalContactChannels = {
    call: canShowContact && cs.allowCall && Boolean(orgRow.phoneVerified) && Boolean(orgRow.phone)
      ? { enabled: true, phone: orgRow.phone, verified: true }
      : null,
    email: canShowContact && cs.allowEmail && Boolean(orgRow.emailVerified) && Boolean(orgRow.email)
      ? { enabled: true, email: orgRow.email, verified: true }
      : null,
    whatsapp:
      canShowContact && cs.allowWhatsApp && Boolean(orgRow.phoneVerified) && phoneDigits.length >= 8
        ? { enabled: true, whatsappNumber: cs.whatsappNumber || orgRow.phone, whatsappDigits: phoneDigits, verified: true }
        : null,
    privacyMode: canShowContact ? 'disclosed' : 'enquiry_first',
  };

  // External Google Maps Directions (Section 3): only when supplier provided an approved destination
  // AND privacy allows (either opted-in before acceptance OR enquiry was accepted)
  const rawApprovedAddr = String(cs.approvedDestinationAddress || '').trim();
  const effectiveDest = rawApprovedAddr || (includeExactAddress ? String(orgRow.address || '').trim() : '');
  const directionsAllowed =
    Boolean(effectiveDest) && (includeExactAddress || Boolean(cs.approveDirectionsBeforeAcceptance));

  const locationDirections = {
    hasApprovedDestination: directionsAllowed,
    approvedDestinationAddress: directionsAllowed ? effectiveDest : null,
    areaLabel: `${orgRow.industrialArea} (PIN ${orgRow.pinCode})`,
    providerName: 'Google Maps',
  };

  return { optionalContactChannels, locationDirections };
}

export function sanitizeOrganisation(row, { includeExactAddress = false } = {}) {
  if (!row) return null;
  const contactSettings = parseContactSettings(row.contactSettings);
  const { optionalContactChannels, locationDirections } = buildSupplierDisclosure(row, { includeExactAddress });

  const base = {
    id: row.id,
    legalName: row.legalName,
    displayName: row.displayName,
    businessType: row.businessType,
    gstin: row.gstin,
    contactPerson: includeExactAddress ? row.contactPerson : undefined,
    email: includeExactAddress ? row.email : undefined,
    phone: includeExactAddress ? row.phone : undefined,
    emailVerified: Boolean(row.emailVerified),
    phoneVerified: Boolean(row.phoneVerified),
    address: includeExactAddress ? row.address : undefined,
    industrialArea: row.industrialArea,
    pinCode: row.pinCode,
    latitude: row.latitude,
    longitude: row.longitude,
    operatingHours: row.operatingHours,
    verificationStatus: row.verificationStatus,
    verificationScope: row.verificationScope,
    verificationNotes: row.verificationNotes,
    verifiedAt: row.verifiedAt,
    capabilities: parseJson(row.capabilities, ['buyer']),
    accountStatus: row.accountStatus,
    avgResponseMinutes: row.avgResponseMinutes,
    totalResponses: row.totalResponses,
    fulfilledCount: row.fulfilledCount,
    staleThresholdDays: row.staleThresholdDays,
    contactSettings: includeExactAddress ? contactSettings : undefined,
    optionalContactChannels,
    locationDirections,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
  return base;
}

function extractToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

export function loadAuthContext(req) {
  const token = extractToken(req);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (!userRow) return null;
    const orgRow = db.prepare('SELECT * FROM organisations WHERE id = ?').get(userRow.organisationId);
    if (!orgRow) return null;
    return {
      user: sanitizeUser(userRow),
      organisation: sanitizeOrganisation(orgRow, { includeExactAddress: true }),
    };
  } catch {
    return null;
  }
}

export function optionalAuth(req, _res, next) {
  req.auth = loadAuthContext(req);
  next();
}

export function requireAuth(req, res, next) {
  const ctx = loadAuthContext(req);
  if (!ctx) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (ctx.user.accountStatus === 'Suspended' || ctx.organisation.accountStatus === 'Suspended') {
    return res.status(403).json({ error: 'Account is suspended. Contact platform administrator.' });
  }
  req.auth = ctx;
  next();
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Authentication required' });
    }
    const roles = req.auth.user.roles || [];
    if (!allowedRoles.some((r) => roles.includes(r))) {
      return res.status(403).json({ error: 'Insufficient role permissions for this action' });
    }
    next();
  };
}

export function hasSupplierRole(user) {
  const roles = user?.roles || [];
  return roles.some((r) => ['factory_supplier', 'dealer', 'repair_shop', 'admin'].includes(r));
}

export function hasBuyerRole(user) {
  const roles = user?.roles || [];
  return roles.some((r) => ['buyer', 'admin'].includes(r));
}
