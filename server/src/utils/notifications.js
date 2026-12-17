import crypto from 'node:crypto';
import { db, parseJson } from '../db.js';

let ioInstance = null;

export function setSocketIO(io) {
  ioInstance = io;
}

export function emitToUser(userId, event, payload) {
  if (ioInstance && userId) {
    ioInstance.to(`user:${userId}`).emit(event, payload);
  }
}

export function emitToOrganisation(orgId, event, payload) {
  if (ioInstance && orgId) {
    ioInstance.to(`org:${orgId}`).emit(event, payload);
  }
}

export function createNotification({
  recipientUserId,
  recipientOrganisationId = null,
  type,
  title,
  body,
  referenceType = null,
  referenceId = null,
  isUrgent = false,
}) {
  const user = db.prepare('SELECT id, notificationPrefs FROM users WHERE id = ?').get(recipientUserId);
  if (!user) return null;

  const prefs = parseJson(user.notificationPrefs, {
    inApp: true,
    email: true,
    push: false,
    urgentAlerts: true,
  });

  const now = new Date().toISOString();
  const id = `ntf_${crypto.randomUUID().slice(0, 12)}`;

  db.prepare(`
    INSERT INTO notifications (
      id, recipientUserId, recipientOrganisationId, type, title, body,
      referenceType, referenceId, channel, readAt, deliveryStatus, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'in_app', NULL, 'Delivered', ?)
  `).run(
    id,
    recipientUserId,
    recipientOrganisationId,
    type,
    title,
    body,
    referenceType,
    referenceId,
    now
  );

  // Configurable optional email/push notification delivery records
  if (prefs.email && (isUrgent || prefs.urgentAlerts !== false)) {
    db.prepare(`
      INSERT INTO notifications (
        id, recipientUserId, recipientOrganisationId, type, title, body,
        referenceType, referenceId, channel, readAt, deliveryStatus, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'email_log', ?, 'Queued (Email Digest/Alert)', ?)
    `).run(
      `ntf_${crypto.randomUUID().slice(0, 12)}`,
      recipientUserId,
      recipientOrganisationId,
      type,
      title,
      body,
      referenceType,
      referenceId,
      now,
      now
    );
  }

  if (prefs.push) {
    db.prepare(`
      INSERT INTO notifications (
        id, recipientUserId, recipientOrganisationId, type, title, body,
        referenceType, referenceId, channel, readAt, deliveryStatus, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'push_log', ?, 'Delivered (Web Push)', ?)
    `).run(
      `ntf_${crypto.randomUUID().slice(0, 12)}`,
      recipientUserId,
      recipientOrganisationId,
      type,
      title,
      body,
      referenceType,
      referenceId,
      now,
      now
    );
  }

  const notificationObj = {
    id,
    recipientUserId,
    recipientOrganisationId,
    type,
    title,
    body,
    referenceType,
    referenceId,
    channel: 'in_app',
    readAt: null,
    deliveryStatus: 'Delivered',
    createdAt: now,
  };

  emitToUser(recipientUserId, 'notification:new', notificationObj);
  return notificationObj;
}

export function notifyOrganisationUsers(orgId, payload) {
  const users = db
    .prepare("SELECT id FROM users WHERE organisationId = ? AND accountStatus = 'Active'")
    .all(orgId);
  return users.map((u) =>
    createNotification({
      ...payload,
      recipientUserId: u.id,
      recipientOrganisationId: orgId,
    })
  );
}
