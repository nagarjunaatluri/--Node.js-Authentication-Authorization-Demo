const jwt = require("jsonwebtoken");
const { read } = require("./store");

function authenticate(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Authentication required: bearer token missing" });

  try {
    req.tokenPayload = jwt.verify(token, process.env.JWT_SECRET);
    const db = read();
    const currentUser = db.users.find(u => u.id === req.tokenPayload.sub);

    if (!currentUser || !currentUser.active) {
      return res.status(401).json({ error: "Account is unavailable" });
    }

    const mode = process.env.AUTHZ_MODE || "jwt-only";
    req.user = mode === "db-backed"
      ? { id: currentUser.id, name: currentUser.name, email: currentUser.email, role: currentUser.role, authzVersion: currentUser.authzVersion }
      : { id: req.tokenPayload.sub, name: req.tokenPayload.name, email: req.tokenPayload.email, role: req.tokenPayload.role };

    next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Forbidden: insufficient permissions", requiredRoles: roles });
    }
    next();
  };
}

module.exports = { authenticate, allowRoles };
