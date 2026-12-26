import assert from "node:assert/strict";

const base = process.env.BASE ?? "http://localhost:8790";
const key = () => crypto.randomUUID();
const desk = { "x-desk": key() };
const call = async (method, path, headers, body) => {
  const res = await fetch(`${base}/api/${path}`, { method, headers, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
};
const input = { patient: "Mia Santos", kind: "rest", from: "2026-12-28", to: "2026-12-30", restrictions: ["No night shifts", "made up"], diagnosis: "SECRET" };

const { code, key: patientKey } = (await call("POST", "certs", desk, input)).body;
const patient = { "x-patient": patientKey };
const hr = { "x-viewer": key() };

assert.equal((await call("GET", `verify/${code}`, hr)).status, 403, "no silent checks");
const seen = await call("POST", `verify/${code}`, hr, { org: "Acme HR" });
assert.equal(seen.body.status, "valid");
assert.equal(seen.body.patient, "M•••• S••••");
assert.equal(seen.body.restrictions, null);
assert.ok(!/SECRET|Santos|night/.test(JSON.stringify(seen.body)), "leaks nothing");

await call("POST", `verify/${code}/ask`, hr);
const mine = (await call("GET", "patient", patient)).body;
assert.ok(!JSON.stringify(mine).includes("SECRET"));
assert.equal(mine.checks[0].org, "Acme HR");
const id = mine.checks[0].id;
assert.equal((await call("POST", `requests/${id}`, { "x-patient": key() }, { answer: "approved" })).status, 404, "only the patient approves");
await call("POST", `requests/${id}`, patient, { answer: "approved" });
assert.deepEqual((await call("GET", `verify/${code}`, hr)).body.restrictions, ["No night shifts"]);
const other = await call("POST", `verify/${code}`, { "x-viewer": key() }, { org: "Someone else" });
assert.equal(other.body.restrictions, null, "approval is per checker");
await call("POST", `requests/${id}`, patient, { answer: "denied" });
assert.equal((await call("GET", `verify/${code}`, hr)).body.restrictions, null, "patient can take it back");

assert.equal((await call("POST", `certs/${code}/revoke`, { "x-desk": key() })).status, 404, "only the issuing desk revokes");
await call("POST", `certs/${code}/revoke`, desk);
assert.equal((await call("GET", `verify/${code}`, hr)).body.status, "revoked");
assert.equal((await call("POST", "verify/nope", hr, { org: "Acme HR" })).status, 404);
assert.equal((await call("POST", "certs", desk, { ...input, to: "2026-12-01" })).status, 400);
assert.equal((await call("POST", "certs", desk, { ...input, from: "2026-02-31" })).status, 400);
console.log("flow ok");
