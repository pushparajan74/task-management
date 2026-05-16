const { verifyAccessToken } = require('./auth');

// ─── Auth Guard ───────────────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }
  const token = authHeader.slice(7);
  try {
    const payload = verifyAccessToken(token);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Access token expired or invalid' });
  }
}

// ─── Simple in-memory rate limiter ────────────────────────────────────────────
const hits = new Map();

function rateLimit(maxRequests, windowMs) {
  return (req, res, next) => {
    const key = req.ip + req.path;
    const now = Date.now();
    const entry = hits.get(key) || { count: 0, start: now };

    if (now - entry.start > windowMs) {
      entry.count = 1;
      entry.start = now;
    } else {
      entry.count++;
    }
    hits.set(key, entry);

    if (entry.count > maxRequests) {
      return res.status(429).json({ error: 'Too many requests, slow down.' });
    }
    next();
  };
}

module.exports = { requireAuth, rateLimit };
