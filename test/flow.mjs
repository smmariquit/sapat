import assert from "node:assert/strict";
import { PATIENTS, seeds } from "../src/practice.js";
import { ROSTER } from "../public/roster.js";

const base = process.env.BASE ?? "http://localhost:8790";
const key = () => crypto.randomUUID();
const call = async (method, path, headers = {}, body) => {
  const res = await fetch(`${base}/api/${path}`, {
    method, headers: body ? { "content-type": "application/json", ...headers } : headers, body: body && JSON.stringify(body),
  });
  return { status: res.status, body: await res.json(), cookie: res.headers.get("set-cookie")?.split(";")[0] };
};

assert.deepEqual(ROSTER.map((p) => p.name), PATIENTS, "desk and server know the same patients");
for (let d = 0; d < 7; d++) {
  const [mia, paolo, grace] = seeds(Date.parse("2026-12-21T04:00Z") + d * 864e5);
  assert.ok(new Date(mia.from).getUTCDay() >= 1 && new Date(mia.to).getUTCDay() <= 5, "Mia rests on work days");
  assert.deepEqual([paolo.from, paolo.to, paolo.restrictions], [grace.from, grace.to, grace.restrictions], "the pair matches");
}

// Issuing needs a desk.
const input = { patient: "Mia Santos", kind: "rest", from: "2026-12-28", to: "2026-12-30", restrictions: ["No night shifts", "made up"], diagnosis: "SECRET" };
assert.equal((await call("POST", "certs", {}, input)).status, 401, "no desk, no certificate");
assert.equal((await call("POST", "session", {}, { passphrase: "wrong" })).status, 401);
const opened = await call("POST", "practice", {}, {});
assert.equal(opened.body.length, 5);
const desk = { "x-desk": "practice", cookie: opened.cookie };
assert.equal((await call("GET", "certs", { cookie: opened.cookie })).status, 401, "a practice desk isn't the clinic");
assert.equal((await call("GET", "certs", { ...desk, cookie: opened.cookie.replace("practice-", "practice-x") })).status, 401, "a changed cookie fails");
assert.equal((await call("POST", "certs", desk, { ...input, patient: "Real Person" })).status, 400, "practice desks can't name anyone");
assert.equal((await call("POST", "certs", desk, { ...input, to: "2026-12-01" })).status, 400);
assert.equal((await call("POST", "certs", desk, { ...input, from: "2026-02-31" })).status, 400);

const { code, key: patientKey } = (await call("POST", "certs", desk, input)).body;
const patient = { "x-patient": patientKey };
const hr = { "x-viewer": key() };

// Checking.
assert.equal((await call("GET", `verify/${code}`, hr)).status, 403, "no silent checks");
const seen = await call("POST", `verify/${code}`, hr, { org: "Acme HR" });
assert.equal(seen.body.status, "valid");
assert.equal(seen.body.patient, "M•••• S••••");
assert.equal(seen.body.restrictions, null);
assert.equal(seen.body.clinic, "Sample Online Clinic");
assert.ok(!/doctor|license|Reyes|diagnosis/i.test(JSON.stringify(seen.body)));
assert.equal((await call("POST", `verify/${code}/name`, hr, { name: "Mia Cruz Santos Lopez" })).body.nameOk, false);
assert.ok(!/SECRET|Santos|night/.test(JSON.stringify(seen.body)), "leaks nothing");
assert.equal((await call("GET", `verify/${code.toLowerCase().replace(/(.{4})(?=.)/g, "$1-")}`, hr)).status, 200, "typed numbers work");
assert.equal((await call("POST", `verify/${code}/name`, hr, { name: "Mia Reyes" })).body.nameOk, false);
assert.equal((await call("POST", `verify/${code}/name`, hr, { name: "mía r. SANTOS" })).body.nameOk, true);

// Asking and answering.
await call("POST", `verify/${code}/ask`, hr, {});
const mine = (await call("GET", "patient", patient)).body;
assert.ok(mine.doctor.license);
assert.ok(!JSON.stringify(mine).includes("SECRET"));
assert.equal(mine.viewers[0].org, "Acme HR");
assert.equal(mine.viewers[0].looks.length, 1, "refreshing isn't a new look");
const id = mine.viewers[0].id;
assert.equal((await call("POST", `requests/${id}`, { "x-patient": key() }, { answer: "approved" })).status, 404, "only the patient approves");
await call("POST", `requests/${id}`, patient, { answer: "approved" });
assert.deepEqual((await call("GET", `verify/${code}`, hr)).body.restrictions, ["No night shifts"]);
const manager = { "x-viewer": key() };
const other = await call("POST", `verify/${code}`, manager, { org: "Acme HR" });
assert.equal(other.body.code, seen.body.code);
assert.equal(other.body.request, null, "same company name cannot copy approval");
assert.equal((await call("GET", "patient", patient)).body.viewers.length, 2);
assert.equal(other.body.restrictions, null, "approval is per checker");
await call("POST", `requests/${id}`, patient, { answer: "denied" });
assert.equal((await call("GET", `verify/${code}`, hr)).body.restrictions, null, "patient can take it back");

// Cancelling.
const stranger = await call("POST", "practice", {}, {});
assert.equal((await call("POST", `certs/${code}/cancel`, { "x-desk": "practice", cookie: stranger.cookie }, {})).status, 404, "only the issuing desk cancels");
await call("POST", `certs/${code}/cancel`, desk, {});
assert.equal((await call("GET", `verify/${code}`, hr)).body.status, "cancelled");
assert.equal((await call("POST", `requests/${id}`, patient, { answer: "approved" })).status, 404);
assert.equal((await call("POST", `verify/${code}/ask`, manager, {})).status, 409);
assert.equal((await call("POST", "verify/nope", hr, { org: "Acme HR" })).status, 404);

if (process.env.DESK_KEY) {
  const { cookie } = await call("POST", "session", {}, { passphrase: process.env.DESK_KEY });
  assert.equal((await call("GET", "certs", { cookie })).status, 200, "the clinic can sign in");
}
console.log("flow ok");
