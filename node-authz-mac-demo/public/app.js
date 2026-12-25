let token = sessionStorage.getItem("accessToken") || "";
const $ = id => document.getElementById(id);
const output = value => $("output").textContent = JSON.stringify(value, null, 2);
const status = message => $("status").textContent = message;
async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(path, { ...options, headers });
  const body = await response.json().catch(() => ({}));
  output({ httpStatus: response.status, body });
  return { response, body };
}
async function loadMode() {
  const { body } = await api("/api/health");
  $("mode").textContent = `Authorization: ${body.mode}`;
}
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const { response, body } = await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email: $("email").value, password: $("password").value }) });
  if (response.ok) {
    token = body.accessToken;
    sessionStorage.setItem("accessToken", token);
    $("session").textContent = JSON.stringify(body.user, null, 2);
    $("logout").hidden = false;
    status("Login successful");
  } else status(body.error || "Login failed");
});
$("logout").addEventListener("click", () => {
  token = "";
  sessionStorage.removeItem("accessToken");
  $("session").textContent = "Not authenticated";
  $("logout").hidden = true;
  status("Token removed from this browser session");
});
$("me").addEventListener("click", async () => {
  const { body } = await api("/api/auth/me");
  if (body.user) $("session").textContent = JSON.stringify(body.user, null, 2);
});
$("secret").addEventListener("click", () => api("/api/admin/secret"));
$("users").addEventListener("click", () => api("/api/users"));
$("changeRole").addEventListener("click", () => api(`/api/users/${encodeURIComponent($("targetId").value)}/role`, { method: "PATCH", body: JSON.stringify({ role: $("newRole").value }) }));
loadMode();
