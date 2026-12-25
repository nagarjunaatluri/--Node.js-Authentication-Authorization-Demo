const express = require("express");
const path = require("node:path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const { read, write, publicUser } = require("./store");
const { authenticate, allowRoles } = require("./middleware");

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });

function audit(actorId, action, targetId, detail = {}) {
  const db = read();
  db.audit.push({ at: new Date().toISOString(), actorId, action, targetId, detail });
  write(db);
}

app.get("/api/health", (_req, res) => res.json({ ok: true, mode: process.env.AUTHZ_MODE || "jwt-only" }));

app.post("/api/auth/register", (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ error: "name, email and password are required" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Invalid email format" });
  if (password.length < 10 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return res.status(400).json({ error: "Password must be 10+ characters and include upper, lower, number and symbol" });
  }
  const db = read();
  if (db.users.some(u => u.email.toLowerCase() === email.toLowerCase())) return res.status(409).json({ error: "Email already registered" });
  const user = { id: `u-${Date.now()}`, name, email: email.toLowerCase(), passwordHash: bcrypt.hashSync(password, 10), role: "EMPLOYEE", active: true, authzVersion: 1 };
  db.users.push(user);
  write(db);
  res.status(201).json({ user: publicUser(user) });
});

app.post("/api/auth/login", loginLimiter, (req, res) => {
  const { email, password } = req.body || {};
  const db = read();
  const user = db.users.find(u => u.email.toLowerCase() === String(email || "").toLowerCase());
  if (!user || !user.active || !bcrypt.compareSync(password || "", user.passwordHash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }
  const token = jwt.sign(
    { sub: user.id, name: user.name, email: user.email, role: user.role, ver: user.authzVersion },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "30m" }
  );
  res.json({ accessToken: token, tokenType: "Bearer", expiresIn: process.env.JWT_EXPIRES_IN || "30m", user: publicUser(user) });
});

app.get("/api/auth/me", authenticate, (req, res) => res.json({ user: req.user }));

app.post("/api/auth/logout", authenticate, (req, res) => {
  // Bearer JWT is stateless in this demo. Client discards it; server-side revocation is an extension task.
  res.json({ message: "Logged out on this client. For immediate server-side logout, add a token denylist or session version check." });
});

app.get("/api/admin/secret", authenticate, allowRoles("ADMIN"), (req, res) => {
  res.json({ message: "Admin-only secret data", accessedBy: req.user.email, authorizationMode: process.env.AUTHZ_MODE || "jwt-only" });
});

app.get("/api/users", authenticate, allowRoles("ADMIN", "MANAGER"), (req, res) => {
  const db = read();
  res.json({ users: db.users.map(publicUser) });
});

app.get("/api/users/:id", authenticate, (req, res) => {
  const db = read();
  const target = db.users.find(u => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: "User not found" });
  if (req.user.role !== "ADMIN" && req.user.role !== "MANAGER" && req.user.id !== target.id) {
    return res.status(403).json({ error: "Forbidden: employees can view only their own profile" });
  }
  if (req.user.role === "MANAGER" && target.role === "ADMIN") {
    return res.status(403).json({ error: "Managers cannot view administrator profiles" });
  }
  res.json({ user: publicUser(target) });
});

app.patch("/api/users/:id/role", authenticate, allowRoles("ADMIN"), (req, res) => {
  const { role } = req.body || {};
  const allowed = ["ADMIN", "MANAGER", "EMPLOYEE"];
  if (!allowed.includes(role)) return res.status(400).json({ error: "Role must be ADMIN, MANAGER or EMPLOYEE" });
  const db = read();
  const target = db.users.find(u => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: "User not found" });
  const previousRole = target.role;
  target.role = role;
  target.authzVersion += 1;
  write(db);
  audit(req.user.id, "ROLE_CHANGED", target.id, { previousRole, newRole: role });
  res.json({ user: publicUser(target), message: "Role updated" });
});

app.patch("/api/users/:id/active", authenticate, allowRoles("ADMIN"), (req, res) => {
  const db = read();
  const target = db.users.find(u => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: "User not found" });
  target.active = Boolean(req.body.active);
  target.authzVersion += 1;
  write(db);
  audit(req.user.id, "ACCOUNT_STATUS_CHANGED", target.id, { active: target.active });
  res.json({ user: publicUser(target) });
});

app.get("/api/admin/audit", authenticate, allowRoles("ADMIN"), (_req, res) => res.json({ events: read().audit }));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

module.exports = app;
