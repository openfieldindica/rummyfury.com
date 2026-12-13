"use strict";
const staging = document.body.dataset.environment === "staging";
const base =
  (staging
    ? "https://rummyfury-staging-api.onrender.com"
    : "https://api.rummyfury.com") + "/v1/auth/deletion/";
const key =
  "rummyfury.deletion.receipt." + (staging ? "staging" : "production");
const el = (id) => document.getElementById(id);
let receipt = "",
  proof = "",
  phone = "",
  busy = false;
try {
  receipt = sessionStorage.getItem(key) || "";
} catch {
  /* Storage can be disabled in private browsers. */
}
async function post(path, body) {
  const response = await fetch(base + path, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 400)
      throw new Error(
        "Verification expired or the code was incorrect. Verify your mobile number again.",
      );
    if (response.status === 429)
      throw new Error("Too many requests. Try again later.");
    throw new Error(
      "Could not complete the request. Retry or contact deletion support.",
    );
  }
  return (await response.json()).data;
}
async function run(action) {
  if (busy) return;
  busy = true;
  for (const b of document.querySelectorAll("button")) b.disabled = true;
  el("message").textContent = "";
  try {
    await action();
  } catch (e) {
    el("message").textContent =
      e instanceof TypeError || e.name === "TimeoutError"
        ? "Connection interrupted. You can retry this step."
        : e.message;
  } finally {
    busy = false;
    for (const b of document.querySelectorAll("button")) b.disabled = false;
  }
}
function bind(id, action) {
  el(id).addEventListener("submit", (e) => {
    e.preventDefault();
    void run(action);
  });
}
function showResult(data) {
  for (const id of ["identify", "verify", "confirm"]) el(id).hidden = true;
  el("result").hidden = false;
  el("reference").textContent =
    "Support reference: " + data.requestId + ". Save this reference.";
  el("state").textContent =
    data.status === "COMPLETED"
      ? "Deletion complete."
      : "Deletion requested. Your account is locked while cleanup is in progress.";
}
async function send() {
  await post("otp/request", { phone });
  proof = "";
  el("code").value = "";
  el("verify").hidden = false;
  el("confirm").hidden = true;
  el("coins").checked = false;
  el("message").textContent =
    "If this mobile number is registered, a code has been sent. Allow 30 seconds before requesting another.";
}
bind("identify", async () => {
  phone = "+91" + el("phone").value;
  await send();
  el("identify").hidden = true;
});
el("resend").addEventListener("click", () => void run(send));
el("change").addEventListener("click", () => {
  phone = "";
  proof = "";
  el("code").value = "";
  el("coins").checked = false;
  el("verify").hidden = true;
  el("confirm").hidden = true;
  el("identify").hidden = false;
  el("message").textContent = "";
  el("phone").focus();
});
bind("verify", async () => {
  proof = (await post("otp/verify", { phone, otp: el("code").value })).proof;
  el("code").value = "";
  el("confirm").hidden = false;
  el("message").textContent =
    "Code verified. Confirm below to submit or recover your deletion request.";
});
bind("confirm", async () => {
  if (!el("coins").checked || !proof) return;
  receipt = proof;
  try {
    sessionStorage.setItem(key, receipt);
  } catch {
    /* The reference is also displayed on success. */
  }
  showResult(
    await post("request", { proof, confirmed: true, coinsAcknowledged: true }),
  );
  proof = "";
  phone = "";
  el("phone").value = "";
});
const status = async () => showResult(await post("status", { receipt }));
el("refresh").addEventListener("click", () => void run(status));
if (receipt) void run(status);
