import crypto from 'node:crypto';
import { db } from '../db.js';

export function recordAuditEvent({
  actorUserId = 'system',
  actorName = 'System',
  actorOrganisationId = null,
  entityType,
  entityId,
  action,
  beforeSummary = null,
  afterSummary = null,
}) {
  const id = `aud_${crypto.randomUUID().slice(0, 12)}`;
  const timestamp = new Date().toISOString();
  db.prepare(`
    INSERT INTO audit_events (
      id, actorUserId, actorName, actorOrganisationId,
      entityType, entityId, action, beforeSummary, afterSummary, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    actorUserId,
    actorName,
    actorOrganisationId,
    entityType,
    entityId,
    action,
    JSON.stringify(beforeSummary ?? {}),
    JSON.stringify(afterSummary ?? {}),
    timestamp
  );
  return id;
}
