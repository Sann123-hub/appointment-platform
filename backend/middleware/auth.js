const jwt = require('jsonwebtoken');
const User = require('../models/User');

// The token only carries a user id; the role is read from the database on every
// request so a demoted or deleted account loses access immediately.
module.exports = async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'No token provided' });

  try {
    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(id).select('name email role phone');
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    req.user = user;
    req.userId = String(user._id);
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

module.exports.isAdmin = (user) => user.role === 'admin';

module.exports.requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Administrator access required' });
  }
  return next();
};
