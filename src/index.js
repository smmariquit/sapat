const RESTRICTIONS = ["No night shifts", "No heavy lifting", "Work from home if possible", "Shorter hours", "Extra breaks"];
const DOCTOR = { name: "Dr. Ana Reyes", license: "0000000 (sample)" };

class Bad extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const token = (bytes) =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes))))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

async function hash(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function text(value, max, label) {
  const clean = typeof value === "string" ? value.trim() : "";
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

export const mask = (name) =>
  name.split(/\s+/).map((part) => [...part][0] + "•".repeat(4)).join(" ");

const status = (cert) => (cert.revoked_at ? "revoked" : "valid");

const publicView = (cert) => ({
  status: status(cert),
  patient: mask(cert.patient),
  kind: cert.kind,
  from: cert.date_from,
  to: cert.date_to,
  issued: cert.issued_at,
  revoked: cert.revoked_at,
  doctor: DOCTOR,
});

const find = async (db, code) => {
  const cert = await db.prepare("SELECT * FROM certs WHERE code = ?").bind(code).first();
  if (!cert) throw new Bad(404, "No certificate has this code.");
  return cert;
};

const findCheck = (db, code, viewer) =>
  db.prepare("SELECT * FROM checks WHERE code = ? AND viewer_hash = ?").bind(code, viewer).first();

const checkView = (cert, check) => ({
  ...publicView(cert),
  org: check.org,
  request: check.request,
  restrictions: check.request === "approved" && !cert.revoked_at ? JSON.parse(cert.restrictions) : null,
});

async function api(request, env, path) {
  const db = env.DB;
  const now = new Date().toISOString();
  const body = request.method === "POST" ? await request.json().catch(() => ({})) : {};
  const route = `${request.method} /${path[0]}${path.length > 2 ? `/*/${path[2]}` : path.length > 1 ? "/*" : ""}`;

  switch (route) {
    case "POST /certs": {
      const desk = await secret(request, "x-desk");
      const patient = text(body.patient, 80, "Patient name");
      const kind = body.kind === "fit" ? "fit" : "rest";
      const from = date(body.from);
      const to = date(body.to);
      if (to < from) throw new Bad(400, "The end date is before the start date.");
      const restrictions = RESTRICTIONS.filter((item) => body.restrictions?.includes?.(item));
      const code = token(9);
      const key = token(24);
      await db.prepare("INSERT INTO certs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)")
        .bind(code, await hash(key), desk, patient, kind, from, to, JSON.stringify(restrictions), now).run();
      return { code, key };
    }
    case "GET /certs": {
      const { results } = await db.prepare("SELECT * FROM certs WHERE desk_hash = ? ORDER BY issued_at DESC LIMIT 50")
        .bind(await secret(request, "x-desk")).all();
      return results.map((c) => ({ ...publicView(c), code: c.code, patient: c.patient }));
    }
    case "POST /certs/*/revoke": {
      const { meta } = await db.prepare("UPDATE certs SET revoked_at = ? WHERE code = ? AND desk_hash = ? AND revoked_at IS NULL")
        .bind(now, path[1], await secret(request, "x-desk")).run();
      if (!meta.changes) throw new Bad(404, "Nothing to revoke.");
      return { ok: true };
    }
    case "GET /patient": {
      const cert = await db.prepare("SELECT * FROM certs WHERE patient_hash = ?").bind(await secret(request, "x-patient")).first();
      if (!cert) throw new Bad(404, "This certificate link doesn't work.");
      const { results } = await db.prepare("SELECT id, org, result, checked_at, request FROM checks WHERE code = ? ORDER BY id DESC")
        .bind(cert.code).all();
      return { ...publicView(cert), patient: cert.patient, code: cert.code, restrictions: JSON.parse(cert.restrictions), checks: results };
    }
    case "POST /requests/*": {
      const answer = body.answer === "approved" ? "approved" : "denied";
      const { meta } = await db.prepare(
        "UPDATE checks SET request = ? WHERE id = ? AND request IS NOT NULL AND code = (SELECT code FROM certs WHERE patient_hash = ?)",
      ).bind(answer, path[1], await secret(request, "x-patient")).run();
      if (!meta.changes) throw new Bad(404, "That request is gone.");
      return { ok: true };
    }
    case "POST /verify/*": {
      const viewer = await secret(request, "x-viewer");
      const org = text(body.org, 80, "Your company or school");
      const cert = await find(db, path[1]);
      await db.prepare(
        "INSERT INTO checks (code, viewer_hash, org, result, checked_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET result = excluded.result, checked_at = excluded.checked_at",
      ).bind(cert.code, viewer, org, status(cert), now).run();
      return checkView(cert, await findCheck(db, cert.code, viewer));
    }
    case "GET /verify/*": {
      const cert = await find(db, path[1]);
      const viewer = await secret(request, "x-viewer");
      await db.prepare("UPDATE checks SET checked_at = ?, result = ? WHERE code = ? AND viewer_hash = ?")
        .bind(now, status(cert), cert.code, viewer).run();
      const check = await findCheck(db, cert.code, viewer);
      if (!check) throw new Bad(403, "Say who is checking first.");
      return checkView(cert, check);
    }
    case "POST /verify/*/ask": {
      const { meta } = await db.prepare("UPDATE checks SET request = 'pending' WHERE code = ? AND viewer_hash = ? AND request IS NULL")
        .bind(path[1], await secret(request, "x-viewer")).run();
      if (!meta.changes) throw new Bad(409, "You already asked.");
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
    const headers = { "cache-control": "no-store" };
    try {
      return Response.json(await api(request, env, url.pathname.slice(5).split("/")), { headers });
    } catch (error) {
      if (!(error instanceof Bad)) console.error(error);
      const known = error instanceof Bad;
      return Response.json({ error: known ? error.message : "Something broke. Try again." }, { status: known ? error.status : 500, headers });
    }
  },
};
