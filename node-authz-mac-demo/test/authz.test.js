const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { read, write, reset } = require("../src/store");

process.env.JWT_SECRET = "test-secret-for-node-test-only";
const app = require("../src/app");
const http = require("node:http");

async function withServer(fn) {
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { await new Promise(resolve => server.close(resolve)); }
}
async function login(base, email, password) {
  const r = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
  return { status: r.status, body: await r.json() };
}
async function call(base, path, token, method = "GET", body) {
  const r = await fetch(`${base}${path}`, { method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() };
}

test("JWT-only mode retains old role claim after demotion (known weakness)", async () => {
  reset();
  process.env.AUTHZ_MODE = "jwt-only";
  await withServer(async base => {
    const admin = await login(base, "admin@example.com", "Admin123!");
    const manager = await login(base, "manager@example.com", "Manager123!");
    assert.equal(admin.status, 200);
    const changed = await call(base, "/api/users/u-manager/role", admin.body.accessToken, "PATCH", { role: "EMPLOYEE" });
    assert.equal(changed.status, 200);
    const oldTokenStillWorks = await call(base, "/api/users", manager.body.accessToken);
    assert.equal(oldTokenStillWorks.status, 200);
  });
});

test("DB-backed mode uses current role after demotion", async () => {
  reset();
  process.env.AUTHZ_MODE = "db-backed";
  await withServer(async base => {
    const admin = await login(base, "admin@example.com", "Admin123!");
    const manager = await login(base, "manager@example.com", "Manager123!");
    const changed = await call(base, "/api/users/u-manager/role", admin.body.accessToken, "PATCH", { role: "EMPLOYEE" });
    assert.equal(changed.status, 200);
    const staleTokenDenied = await call(base, "/api/users", manager.body.accessToken);
    assert.equal(staleTokenDenied.status, 403);
  });
});

test("missing token is 401 and employee cannot read another employee profile", async () => {
  reset();
  process.env.AUTHZ_MODE = "db-backed";
  await withServer(async base => {
    const noToken = await fetch(`${base}/api/auth/me`);
    assert.equal(noToken.status, 401);
    const employee = await login(base, "employee@example.com", "Employee123!");
    const own = await call(base, "/api/users/u-employee", employee.body.accessToken);
    const other = await call(base, "/api/users/u-manager", employee.body.accessToken);
    assert.equal(own.status, 200);
    assert.equal(other.status, 403);
  });
});
