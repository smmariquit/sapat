// Every visitor gets their own practice clinic with these made-up patients.
export const PATIENTS = [
  "Mia Santos", "Paolo Mendoza", "Grace Villanueva", "Ramon Cruz",
  "Liza Ramos", "Jun Bautista", "Aira Flores", "Noel Garcia",
];

const DAY = 864e5;
const iso = (time) => new Date(time).toISOString().slice(0, 10);

export function seeds(now = Date.now()) {
  const today = Date.parse(iso(now + 8 * 36e5)); // Manila date
  const weekday = new Date(today).getUTCDay();
  const monday = today - ((weekday + 6) % 7) * DAY;
  const miaStart = weekday >= 1 && weekday <= 3 ? today : monday + 7 * DAY;
  const cert = (patient, start, days, extra = {}) => ({
    patient, kind: "rest", from: iso(start), to: iso(start + (days - 1) * DAY),
    issued: iso(Math.min(start, today)), restrictions: [], ...extra,
  });
  const lastWeek = monday - 7 * DAY;
  return [
    cert("Mia Santos", miaStart, 3, { restrictions: ["No night shifts"] }),
    cert("Paolo Mendoza", lastWeek + DAY, 3),
    cert("Grace Villanueva", lastWeek + DAY, 3),
    cert("Ramon Cruz", monday - 14 * DAY, 5, { restrictions: ["No heavy lifting"], seenBy: "Tala Logistics HR" }),
    cert("Liza Ramos", lastWeek + 3 * DAY, 1, { cancelled: true }),
  ];
}
