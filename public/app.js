import { ROSTER } from "/roster.js";

if (self !== top) document.documentElement.classList.add("framed");

export const $ = (selector) => document.querySelector(selector);

export function el(tag, props = {}, ...children) {
  const { role, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (role) node.setAttribute("role", role);
  node.append(...children.filter(Boolean));
  return node;
}

export function browserKey(name) {
  let key = localStorage.getItem(name);
  if (!key) localStorage.setItem(name, (key = crypto.randomUUID()));
  return key;
}

export const saved = (name) => JSON.parse(localStorage.getItem(name) ?? "{}");
export const save = (name, value) => localStorage.setItem(name, JSON.stringify(value));

export async function api(method, path, headers = {}, body = {}) {
  const init = method === "POST" ? { headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) } : { headers };
  let res;
  try {
    res = await fetch(`/api/${path}`, { method, ...init });
  } catch {
    throw new Error("You're offline, or the site is. Check your connection and try again.");
  }
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}

const long = { month: "long", day: "numeric", year: "numeric" };
export const day = (iso) => new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString("en-PH", long);
export const time = (iso) => new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const purpose = (cert) => (cert.kind === "rest" ? "Needs rest" : "Fit to work or study");
export function dates({ from, to }) {
  if (from === to) return day(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return day(to).replace(/ (\d+),/, ` ${Number(from.slice(8))} to $1,`);
  return `${day(from)} to ${day(to)}`;
}
export const number = (code) => code.replace(/(.{4})(?=.)/g, "$1-");

export const facts = (cert) => el("dl", { className: "facts" }, ...[
  ["Patient", cert.patient], ["Purpose", purpose(cert)], ["Dates", dates(cert)], ["Doctor", cert.doctor.name],
  ["PRC license", cert.doctor.license], ["Clinic", cert.doctor.clinic], ["Issued", day(cert.issued)], ["Number", number(cert.code)],
].flatMap(([term, value]) => [el("dt", { textContent: term }), el("dd", { textContent: value })]));

// Redraw a part only when its own data changed, so nobody loses what they were typing.
export function part(node, state, build) {
  const next = JSON.stringify(state);
  if (node.state === next) return;
  node.state = next;
  node.replaceChildren(...[build()].flat().filter(Boolean));
}

export async function during(button, work, error = $("#error")) {
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  error.textContent = "";
  try {
    await work();
  } catch (problem) {
    error.textContent = problem.message;
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
}

export function poll(work) {
  setInterval(() => { if (!document.hidden) work(); }, 2000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) work(); });
}

export const PRACTICE = { "x-desk": "practice" };

export async function newPractice() {
  const certs = await api("POST", "practice");
  save("practice", Object.fromEntries(certs.map(({ code, key, patient }) =>
    [code, { key, patient, diagnosis: ROSTER.find((p) => p.name === patient)?.diagnosis }])));
}

export async function practiceCerts() {
  try {
    const certs = await api("GET", "certs", PRACTICE);
    if (certs.some((cert) => saved("practice")[cert.code])) return certs;
  } catch (error) {
    if (error.status !== 401) throw error;
  }
  await newPractice();
  return api("GET", "certs", PRACTICE);
}
