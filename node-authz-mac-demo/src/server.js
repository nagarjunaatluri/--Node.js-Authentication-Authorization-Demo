const crypto = require("node:crypto");
if (!process.env.JWT_SECRET) process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
const { ensureStore } = require("./store");
const app = require("./app");
ensureStore();
const port = Number(process.env.PORT || 3000);
app.listen(port, () => {
  console.log(`Auth demo running at http://localhost:${port}`);
  console.log(`Authorization mode: ${process.env.AUTHZ_MODE || "jwt-only"}`);
  console.log("For repeatable sessions, set JWT_SECRET in your shell before starting.");
});
