const fs = require("node:fs");
const path = require("node:path");
const bcrypt = require("bcryptjs");

const DATA_DIR = path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

function ensureStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const users = [
      { id: "u-admin", name: "Alex Admin", email: "admin@example.com", passwordHash: bcrypt.hashSync("Admin123!", 10), role: "ADMIN", active: true, authzVersion: 1 },
      { id: "u-manager", name: "Morgan Manager", email: "manager@example.com", passwordHash: bcrypt.hashSync("Manager123!", 10), role: "MANAGER", active: true, authzVersion: 1 },
      { id: "u-employee", name: "Evan Employee", email: "employee@example.com", passwordHash: bcrypt.hashSync("Employee123!", 10), role: "EMPLOYEE", active: true, authzVersion: 1 }
    ];
    write({ users, audit: [] });
  }
}

function read() {
  ensureStore();
  return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
}

function write(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function reset() {
  if (fs.existsSync(DATA_FILE)) fs.unlinkSync(DATA_FILE);
  ensureStore();
}

function publicUser(user) {
  const { passwordHash, ...safe } = user;
  return safe;
}

module.exports = { read, write, reset, publicUser, ensureStore };
