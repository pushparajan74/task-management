const express = require('express');
const router  = express.Router();
const { queries } = require('../db');
const { requireAuth } = require('../middleware');

router.use(requireAuth);

router.get('/dashboard', (req, res) => {
  const uid = req.user.id;
  const args = [uid, uid, uid, uid, uid, uid, uid, uid, uid, uid, uid, uid];
  const stats    = queries.analytics.get(...args);
  const priority = queries.priorityStats.all(uid, uid);
  const weekly   = queries.weeklyActivity.all(uid);
  const activity = queries.getMyActivity.all(uid);

  res.json({ stats, priority, weekly, activity });
});

module.exports = router;
