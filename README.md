# Sapat

Sapat is a medical certificate that HR or a school can check without learning the diagnosis. The patient sees that it was checked, under the name the checker gave, and decides whether to share work restrictions.

Two certificates, one issued for depression and one for flu, come back identical to a checker apart from the patient's initials. There's no field for the illness on the page and no column for it in the database.

This is a hackathon prototype. The doctor, license number and patients are made up, and there's no doctor login yet. Don't enter real health information.

## Run it

You need Node 22 and Wrangler 4.

```
npm run db
npm run dev
npm test
```

Open http://localhost:8790. The test needs the dev server running.

## How it handles privacy

- The database has no diagnosis column. The doctor's desk keeps the diagnosis in that browser only.
- A checker sees initials, dates, purpose, doctor and license number.
- A checker can only ask about work restrictions. Each checker needs the patient's approval, and the patient can take it back.
- Checkers type their own company name, and nobody verifies it yet.
- The check never reads the paper. It shows the clinic's own record for a person to compare, so it catches a certificate that was never issued and not a forged one whose initials and dates match.

Original code is MIT licensed, see LICENSE.

The QR code library in `public/qrcode.js` is by Kazuhiko Arase (MIT).
