import express from 'express';
import { db } from '../db.js';
import { requireAuth } from '../utils/auth.js';

const router = express.Router();

router.get('/notifications', requireAuth, (req, res) => {
  const includeLogs = req.query.includeLogs === 'true';
  const rows = includeLogs
    ? db
        .prepare('SELECT * FROM notifications WHERE recipientUserId = ? ORDER BY createdAt DESC LIMIT 80')
        .all(req.auth.user.id)
    : db
        .prepare("SELECT * FROM notifications WHERE recipientUserId = ? AND channel = 'in_app' ORDER BY createdAt DESC LIMIT 60")
        .all(req.auth.user.id);

  const unread = db
    .prepare("SELECT COUNT(*) AS count FROM notifications WHERE recipientUserId = ? AND channel = 'in_app' AND readAt IS NULL")
    .get(req.auth.user.id);

  res.json({
    unreadCount: unread?.count || 0,
    notifications: rows,
  });
});

router.post('/notifications/:id/read', requireAuth, (req, res) => {
  const now = new Date().toISOString();
  db.prepare('UPDATE notifications SET readAt = COALESCE(readAt, ?) WHERE id = ? AND recipientUserId = ?').run(
    now,
    req.params.id,
    req.auth.user.id
  );
  res.json({ ok: true });
});

router.post('/notifications/read-all', requireAuth, (req, res) => {
  const now = new Date().toISOString();
  db.prepare("UPDATE notifications SET readAt = ? WHERE recipientUserId = ? AND channel = 'in_app' AND readAt IS NULL").run(
    now,
    req.auth.user.id
  );
  res.json({ ok: true });
});

export default router;
