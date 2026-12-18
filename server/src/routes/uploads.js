import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import { db, parseJson } from '../db.js';
import { requireAuth } from '../utils/auth.js';
import { recordAuditEvent } from '../utils/audit.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const UPLOADS_DIR = process.env.VERCEL
  ? '/tmp/uploads'
  : path.resolve(__dirname, '../../uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '') || '.bin';
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Allowed: PNG, JPEG, WEBP, PDF, TXT.'));
    }
    cb(null, true);
  },
});

const router = express.Router();

router.post('/uploads/photo', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image file provided.' });
  const url = `/uploads/${req.file.filename}`;
  res.status(201).json({
    url,
    fileName: req.file.originalname,
    mimeType: req.file.mimetype,
  });
});

router.post('/uploads/evidence', requireAuth, upload.single('file'), (req, res) => {
  const {
    listingId = null,
    requestId = null,
    documentType = 'Other',
    notes = '',
    referenceText = '',
  } = req.body || {};

  if (!req.file && !referenceText) {
    return res.status(400).json({ error: 'Upload a document file or enter a document reference.' });
  }

  if (listingId) {
    const listing = db.prepare('SELECT id, supplierOrganisationId, evidenceRefs FROM spare_part_listings WHERE id = ?').get(listingId);
    if (!listing) return res.status(404).json({ error: 'Listing not found.' });
    if (listing.supplierOrganisationId !== req.auth.organisation.id && !req.auth.user.roles.includes('admin')) {
      return res.status(403).json({ error: 'Forbidden.' });
    }
  }

  const now = new Date().toISOString();
  const id = `evd_${crypto.randomUUID().slice(0, 10)}`;
  const storageRef = req.file ? `/uploads/${req.file.filename}` : `ref:${String(referenceText).trim()}`;
  const fileName = req.file ? req.file.originalname : `${documentType} (${String(referenceText).trim()})`;
  const mimeType = req.file ? req.file.mimetype : 'text/plain';

  db.prepare(`
    INSERT INTO evidence_documents (
      id, ownerOrganisationId, listingId, requestId, documentType, fileName, mimeType, storageRef, notes, reviewStatus, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)
  `).run(
    id,
    req.auth.organisation.id,
    listingId || null,
    requestId || null,
    documentType,
    fileName,
    mimeType,
    storageRef,
    String(notes || '').trim(),
    now
  );

  if (listingId) {
    const listing = db.prepare('SELECT evidenceRefs FROM spare_part_listings WHERE id = ?').get(listingId);
    const refs = parseJson(listing?.evidenceRefs, []);
    refs.push(`${documentType}: ${fileName}`);
    db.prepare('UPDATE spare_part_listings SET evidenceRefs = ?, updatedAt = ? WHERE id = ?').run(
      JSON.stringify(refs),
      now,
      listingId
    );
  }

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'EvidenceDocument',
    entityId: id,
    action: 'EVIDENCE_UPLOADED',
    afterSummary: { documentType, fileName, listingId },
  });

  const doc = db.prepare('SELECT * FROM evidence_documents WHERE id = ?').get(id);
  res.status(201).json({ evidence: doc });
});

export default router;
