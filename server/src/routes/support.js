import crypto from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { db } from '../db.js';
import { PLATFORM_SUPPORT_INFO, SUPPORT_CATEGORIES } from '../constants.js';
import { optionalAuth, requireAuth, requireRole } from '../utils/auth.js';
import { recordAuditEvent } from '../utils/audit.js';
import { createNotification, notifyOrganisationUsers } from '../utils/notifications.js';

const router = express.Router();

const supportSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many support requests from this address. Please try again in a few minutes.' },
});

function generateTicketNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomInt(1000, 9999);
  return `MSP-SUP-${datePart}-${rand}`;
}

router.get('/support/info', (_req, res) => {
  res.json({
    support: PLATFORM_SUPPORT_INFO,
    categories: SUPPORT_CATEGORIES,
  });
});

router.post('/support/tickets', supportSubmitLimiter, optionalAuth, (req, res) => {
  const {
    fullName,
    businessName = '',
    email = '',
    phone = '',
    category,
    subject,
    message,
    website = '', // Honeypot spam protection field
  } = req.body || {};

  // Silent spam drop if honeypot was populated by automated bot
  if (String(website).trim() !== '') {
    return res.status(201).json({
      ticketNumber: generateTicketNumber(),
      status: 'Open',
      message: 'Thank you. Your support request has been received.',
    });
  }

  if (!fullName || !String(fullName).trim()) {
    return res.status(400).json({ error: 'Full name is required.' });
  }
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPhone = String(phone || '').trim();
  if (!cleanEmail && !cleanPhone) {
    return res.status(400).json({ error: 'Please provide an email address or phone number.' });
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!SUPPORT_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Please select a valid enquiry category.' });
  }
  if (!subject || !String(subject).trim()) {
    return res.status(400).json({ error: 'Subject is required.' });
  }
  if (!message || String(message).trim().length < 10) {
    return res.status(400).json({ error: 'Please enter a message of at least 10 characters.' });
  }

  const now = new Date().toISOString();
  const id = `tkt_${crypto.randomUUID().slice(0, 10)}`;
  let ticketNumber = generateTicketNumber();
  while (db.prepare('SELECT id FROM support_tickets WHERE ticketNumber = ?').get(ticketNumber)) {
    ticketNumber = generateTicketNumber();
  }

  const userId = req.auth?.user?.id || null;
  const organisationId = req.auth?.organisation?.id || null;

  db.prepare(`
    INSERT INTO support_tickets (
      id, ticketNumber, userId, organisationId, fullName, businessName, email, phone,
      category, subject, message, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?)
  `).run(
    id,
    ticketNumber,
    userId,
    organisationId,
    String(fullName).trim(),
    String(businessName || '').trim(),
    cleanEmail,
    cleanPhone,
    category,
    String(subject).trim(),
    String(message).trim(),
    now,
    now
  );

  recordAuditEvent({
    actorUserId: userId || 'visitor',
    actorName: String(fullName).trim(),
    actorOrganisationId: organisationId,
    entityType: 'SupportTicket',
    entityId: id,
    action: 'SUPPORT_TICKET_CREATED',
    afterSummary: { ticketNumber, category, subject: String(subject).trim() },
  });

  // Notify platform admins without exposing private admin details back to the submitter
  const admins = db.prepare("SELECT DISTINCT organisationId FROM users WHERE roles LIKE '%admin%'").all();
  for (const adm of admins) {
    notifyOrganisationUsers(adm.organisationId, {
      type: 'support_ticket_created',
      title: `Support Ticket ${ticketNumber}: ${category}`,
      body: `${String(fullName).trim()} (${String(businessName || 'Visitor').trim()}) — ${String(subject).trim()}`,
      referenceType: 'SupportTicket',
      referenceId: id,
      isUrgent: category === 'Report a Listing/User' || category === 'Complaint',
    });
  }

  res.status(201).json({
    id,
    ticketNumber,
    status: 'Open',
    createdAt: now,
    message: `Your support request has been routed to our platform team. Reference: ${ticketNumber}`,
  });
});

router.get('/support/my-tickets', requireAuth, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM support_tickets WHERE userId = ? ORDER BY createdAt DESC')
    .all(req.auth.user.id);
  res.json({ tickets: rows });
});

router.get('/admin/support-tickets', requireAuth, requireRole('admin'), (_req, res) => {
  const rows = db
    .prepare(`
      SELECT * FROM support_tickets
      ORDER BY CASE status WHEN 'Open' THEN 0 WHEN 'In Progress' THEN 1 ELSE 2 END, createdAt DESC
    `)
    .all();
  res.json({ tickets: rows });
});

router.patch('/admin/support-tickets/:id', requireAuth, requireRole('admin'), (req, res) => {
  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Support ticket not found.' });

  const { status = ticket.status, adminNotes = ticket.adminNotes, assignedTo = ticket.assignedTo } = req.body || {};
  if (!['Open', 'In Progress', 'Resolved', 'Closed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid ticket status.' });
  }

  const now = new Date().toISOString();
  const resolvedAt = ['Resolved', 'Closed'].includes(status) ? ticket.resolvedAt || now : null;

  db.prepare(`
    UPDATE support_tickets
    SET status = ?, adminNotes = ?, assignedTo = ?, resolvedAt = ?, updatedAt = ?
    WHERE id = ?
  `).run(status, String(adminNotes || '').trim(), String(assignedTo || '').trim(), resolvedAt, now, ticket.id);

  recordAuditEvent({
    actorUserId: req.auth.user.id,
    actorName: req.auth.user.name,
    actorOrganisationId: req.auth.organisation.id,
    entityType: 'SupportTicket',
    entityId: ticket.id,
    action: 'SUPPORT_TICKET_UPDATED',
    beforeSummary: { status: ticket.status },
    afterSummary: { status, adminNotes },
  });

  if (ticket.userId) {
    createNotification({
      recipientUserId: ticket.userId,
      recipientOrganisationId: ticket.organisationId,
      type: 'support_ticket_updated',
      title: `Support Ticket ${ticket.ticketNumber}: ${status}`,
      body: adminNotes || `Your support request status was updated to "${status}".`,
      referenceType: 'SupportTicket',
      referenceId: ticket.id,
    });
  }

  const updated = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(ticket.id);
  res.json({ ticket: updated });
});

export default router;
