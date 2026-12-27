import { PATIENTS, seeds } from "./practice.js";

const RESTRICTIONS = ["No night shifts", "No heavy lifting", "Work from home if possible", "Shorter hours", "Extra breaks"];
const DOCTOR = { name: "Dr. Ana Reyes", license: "0000000 (sample)", clinic: "Sample Online Clinic" };
const CLINIC = "clinic";
const SESSION_HOURS = { clinic: 12, practice: 24 * 7 };
const NAME_TRIES = 5;

class Bad extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const bytes = (value) => new TextEncoder().encode(value);
const hash = async (value) => hex(await crypto.subtle.digest("SHA-256", bytes(value)));

const token = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

// No I, L, O or U, so a printed number can be typed back in.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => ALPHABET[b % 32]).join("");
const cleanCode = (value) => value.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/[IL]/g, "1").replaceAll("O", "0");

function text(value, max, label) {
  const clean = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!clean || clean.length > max) throw new Bad(400, `${label} is required (up to ${max} characters).`);
  return clean;
}

function date(value) {
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value);
  if (!ok) throw new Bad(400, "Enter valid dates.");
  return value;
}

async function secret(request, header) {
  const value = request.headers.get(header) ?? "";
  if (!/^[\w-]{20,64}$/.test(value)) throw new Bad(401, "This browser has no key for that.");
  return hash(value);
}

async function sign(env, value) {
  const key = await crypto.subtle.importKey("raw", bytes(env.DESK_KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, bytes(value)));
}

const cookieName = (desk) => (desk === CLINIC ? "clinic" : "practice");

async function sessionCookie(env, url, desk) {
  const hours = SESSION_HOURS[cookieName(desk)];
  const value = `${desk}.${Date.now() + hours * 36e5}`;
  const secure = url.protocol === "https:" ? "; Secure" : "";
  return `${cookieName(desk)}=${value}.${await sign(env, value)}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${hours * 3600}${secure}`;
}

async function desk(request, env) {
  const name = request.headers.get("x-desk") === "practice" ? "practice" : "clinic";
  const cookie = (request.headers.get("cookie") ?? "").split(/;\s*/).find((part) => part.startsWith(`${name}=`)) ?? "";
  const [id, expires, signature] = cookie.slice(name.length + 1).split(".");
  const ok = id && signature === await sign(env, `${id}.${expires}`) && Number(expires) > Date.now() && cookieName(id) === name;
  if (!ok) throw new Bad(401, "Sign in to open the desk.");
  return id;
}

async function limit(request, env, what) {
  const { success } = await env.LIMIT.limit({ key: `${what}:${request.headers.get("cf-connecting-ip") ?? "local"}` });
  if (!success) throw new Bad(429, "Too many tries. Wait a minute, then try again.");
}

const mask = (name) => name.split(" ").map((part) => [...part][0] + "•".repeat(4)).join(" ");
const plain = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

function sameName(typed, actual) {
  const given = plain(typed);
  const wanted = plain(actual);
  if (!wanted.length) return false;
  if (given.join(" ") === wanted.join(" ")) return true;
  return wanted.length === 2 && given.length === 3 && given[1].length === 1 &&
    given[0] === wanted[0] && given[2] === wanted[1];
}

const status = (cert) => (cert.cancelled_at ? "cancelled" : "valid");

const certView = (cert) => ({
  code: cert.code,
  status: status(cert),
  patient: mask(cert.patient),
  kind: cert.kind,
  from: cert.date_from,
  to: cert.date_to,
  issued: cert.issued_at,
  cancelled: cert.cancelled_at,
  clinic: DOCTOR.clinic,
});

const viewerView = (cert, viewer) => ({
  ...certView(cert),
  org: viewer.org,
  nameOk: viewer.name_ok === null ? null : Boolean(viewer.name_ok),
  nameTriesLeft: NAME_TRIES - viewer.name_tries,
  request: viewer.request,
  restrictions: viewer.request === "approved" && !cert.cancelled_at ? JSON.parse(cert.restrictions) : null,
});

const findCert = async (db, code) => {
  const cert = await db.prepare("SELECT * FROM certs WHERE code = ?").bind(cleanCode(code)).first();
  if (!cert) throw new Bad(404, "No certificate has this number.");
  return cert;
};

const findViewer = async (db, code, viewer) => {
  const found = await db.prepare("SELECT * FROM viewers WHERE code = ? AND viewer_hash = ?").bind(code, viewer).first();
  if (!found) throw new Bad(403, "Say who is checking first.");
  return found;
};

// An open page counts as one look an hour, and a reload within a minute isn't a new look.
const logLook = (db, viewer, cert, now, polling) =>
  db.prepare("INSERT INTO looks (viewer_id, result, looked_at) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM looks WHERE viewer_id = ?1 AND looked_at > ?4)")
    .bind(viewer.id, status(cert), now, new Date(Date.parse(now) - (polling ? 36e5 : 6e4)).toISOString()).run();

const insertCert = (db, cert) =>
  db.prepare("INSERT INTO certs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(cert.code, cert.patientHash, cert.desk, cert.patient, cert.kind, cert.from, cert.to, JSON.stringify(cert.restrictions), cert.issued, cert.cancelled ?? null, cert.now);

async function openPractice(db, id, now) {
  const made = [];
  const statements = [
    db.prepare("DELETE FROM certs WHERE desk LIKE 'practice-%' AND created_at < ?")
      .bind(new Date(Date.parse(now) - SESSION_HOURS.practice * 36e5).toISOString()),
  ];
  for (const seed of seeds(Date.parse(now))) {
    const code = newCode();
    const key = token();
    const issued = new Date(Math.min(Date.parse(now), Date.parse(`${seed.issued}T01:30:00.000Z`))).toISOString();
    statements.push(insertCert(db, { ...seed, code, patientHash: await hash(key), desk: id, issued, cancelled: seed.cancelled ? `${seed.issued}T06:00:00.000Z` : null, now }));
    if (seed.seenBy) {
      const viewer = await hash(token());
      statements.push(
        db.prepare("INSERT INTO viewers (code, viewer_hash, org, request, name_ok, name_tries) VALUES (?, ?, ?, 'approved', 1, 1)").bind(code, viewer, seed.seenBy),
        db.prepare("INSERT INTO looks (viewer_id, result, looked_at) SELECT id, 'valid', ? FROM viewers WHERE viewer_hash = ?").bind(`${seed.issued}T03:12:00.000Z`, viewer),
      );
    }
    made.push({ patient: seed.patient, code, key });
  }
  await db.batch(statements);
  return made;
}

async function api(request, env, url, headers) {
  const path = url.pathname.slice(5).split("/");
  const db = env.DB;
  const now = new Date().toISOString();
  if (!env.DESK_KEY) throw new Bad(503, "The clinic needs to finish setup.");
  if (request.method === "POST" && !request.headers.get("content-type")?.startsWith("application/json")) throw new Bad(415, "Send JSON.");
  const body = request.method === "POST" ? await request.json().catch(() => null) ?? {} : {};
  const route = `${request.method} /${path[0]}${path.length > 2 ? `/*/${path[2]}` : path.length > 1 ? "/*" : ""}`;

  switch (route) {
    case "POST /practice": {
      await limit(request, env, "practice");
      const id = `practice-${crypto.randomUUID()}`;
      const certs = await openPractice(db, id, now);
      headers.set("set-cookie", await sessionCookie(env, url, id));
      return certs;
    }
    case "POST /session": {
      await limit(request, env, "session");
      const typed = typeof body.passphrase === "string" ? body.passphrase.trim() : "";
      if (await hash(typed) !== await hash(env.DESK_KEY)) throw new Bad(401, "That passphrase isn't right.");
      headers.set("set-cookie", await sessionCookie(env, url, CLINIC));
      return { ok: true };
    }
    case "DELETE /session":
      headers.set("set-cookie", "clinic=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0");
      return { ok: true };
    case "GET /certs": {
      const { results } = await db.prepare("SELECT *, (SELECT COUNT(*) FROM viewers WHERE viewers.code = certs.code) AS viewers FROM certs WHERE desk = ? ORDER BY created_at DESC, issued_at DESC LIMIT 50")
        .bind(await desk(request, env)).all();
      return results.map((c) => ({ ...certView(c), patient: c.patient, viewers: c.viewers }));
    }
    case "POST /certs": {
      const id = await desk(request, env);
      const patient = text(body.patient, 80, "Patient name");
      if (id !== CLINIC && !PATIENTS.includes(patient)) throw new Bad(400, "The practice desk only issues to its made-up patients.");
      const from = date(body.from);
      const to = date(body.to);
      if (to < from) throw new Bad(400, "The end date is before the start date.");
      const code = newCode();
      const key = token();
      await insertCert(db, {
        code, patientHash: await hash(key), desk: id, patient, kind: body.kind === "fit" ? "fit" : "rest", from, to,
        restrictions: RESTRICTIONS.filter((item) => body.restrictions?.includes?.(item)), issued: now, now,
      }).run();
      return { code, key };
    }
    case "POST /certs/*/cancel": {
      const { meta } = await db.prepare("UPDATE certs SET cancelled_at = ? WHERE code = ? AND desk = ? AND cancelled_at IS NULL")
        .bind(now, path[1], await desk(request, env)).run();
      if (!meta.changes) throw new Bad(404, "There's nothing to cancel.");
      return { ok: true };
    }
    case "GET /patient": {
      const cert = await db.prepare("SELECT * FROM certs WHERE patient_hash = ?").bind(await secret(request, "x-patient")).first();
      if (!cert) throw new Bad(404, "This certificate link doesn't work.");
      const [viewers, looks] = await db.batch([
        db.prepare("SELECT id, org, request FROM viewers WHERE code = ? ORDER BY id DESC").bind(cert.code),
        db.prepare("SELECT viewer_id, looked_at FROM looks WHERE viewer_id IN (SELECT id FROM viewers WHERE code = ?) ORDER BY looked_at DESC LIMIT 200").bind(cert.code),
      ]);
      return {
        ...certView(cert),
        patient: cert.patient,
        doctor: DOCTOR,
        restrictions: JSON.parse(cert.restrictions),
        viewers: viewers.results.map((v) => ({ ...v, looks: looks.results.filter((l) => l.viewer_id === v.id).map((l) => l.looked_at) })),
      };
    }
    case "POST /requests/*": {
      const answer = body.answer === "approved" ? "approved" : "denied";
      const { meta } = await db.prepare(
        "UPDATE viewers SET request = ? WHERE id = ? AND request IS NOT NULL AND code = (SELECT code FROM certs WHERE patient_hash = ? AND cancelled_at IS NULL)",
      ).bind(answer, path[1], await secret(request, "x-patient")).run();
      if (!meta.changes) throw new Bad(404, "That request is gone.");
      return { ok: true };
    }
    case "POST /verify/*": {
      const key = await secret(request, "x-viewer");
      const org = text(body.org, 80, "Your company or school");
      const cert = await findCert(db, path[1]);
      await db.prepare("INSERT INTO viewers (code, viewer_hash, org) VALUES (?, ?, ?) ON CONFLICT DO NOTHING").bind(cert.code, key, org).run();
      const viewer = await findViewer(db, cert.code, key);
      await logLook(db, viewer, cert, now, false);
      return viewerView(cert, viewer);
    }
    case "GET /verify/*": {
      const key = await secret(request, "x-viewer");
      const cert = await findCert(db, path[1]);
      const viewer = await findViewer(db, cert.code, key);
      await logLook(db, viewer, cert, now, request.headers.has("x-poll"));
      return viewerView(cert, viewer);
    }
    case "POST /verify/*/name": {
      const key = await secret(request, "x-viewer");
      const typed = text(body.name, 120, "The name on your copy");
      const cert = await findCert(db, path[1]);
      const viewer = await findViewer(db, cert.code, key);
      const { meta } = await db.prepare("UPDATE viewers SET name_ok = ?, name_tries = name_tries + 1 WHERE id = ? AND name_tries < ? AND name_ok IS NOT 1")
        .bind(sameName(typed, cert.patient) ? 1 : 0, viewer.id, NAME_TRIES).run();
      if (!meta.changes) throw new Bad(429, "You've used all the tries. Ask the employee for a new copy.");
      return viewerView(cert, await findViewer(db, cert.code, key));
    }
    case "POST /verify/*/ask": {
      const { meta } = await db.prepare("UPDATE viewers SET request = 'pending' WHERE code = ? AND viewer_hash = ? AND request IS NULL AND EXISTS (SELECT 1 FROM certs WHERE certs.code = viewers.code AND cancelled_at IS NULL)")
        .bind(cleanCode(path[1]), await secret(request, "x-viewer")).run();
      if (!meta.changes) throw new Bad(409, "This certificate was cancelled or you already asked.");
      return { ok: true };
    }
  }
  throw new Bad(404, "Not found.");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      const page = url.pathname.startsWith("/v/") ? "/verify" : "/patient";
      return env.ASSETS.fetch(new Request(new URL(page, url), request));
    }
    const headers = new Headers({ "cache-control": "no-store" });
    try {
      return Response.json(await api(request, env, url, headers), { headers });
    } catch (error) {
      const known = error instanceof Bad;
      if (!known) console.error(error);
      return Response.json({ error: known ? error.message : "Something broke. Try again." }, { status: known ? error.status : 500, headers });
    }
  },
};
