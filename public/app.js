export const $ = (selector) => document.querySelector(selector);

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child != null));
  return node;
}

export function browserKey(name) {
  let key = localStorage.getItem(name);
  if (!key) localStorage.setItem(name, (key = crypto.randomUUID()));
  return key;
}

export async function api(method, path, headers, body) {
  const res = await fetch(`/api/${path}`, { method, headers, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data.error), { status: res.status });
  return data;
}

export const day = (iso) => new Date(`${iso.slice(0, 10)}T00:00`).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric" });
export const time = (iso) => new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const purpose = (cert) => (cert.kind === "rest" ? "Needs rest" : "Fit to work or study");
export const dates = (cert) => (cert.from === cert.to ? day(cert.from) : `${day(cert.from)} to ${day(cert.to)}`);

export const facts = (rows) => el("dl", {}, ...rows.flatMap(([term, value]) => [el("dt", { textContent: term }), el("dd", { textContent: value })]));
