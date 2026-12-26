# Sapat

Sapat is a medical certificate that HR or a school can check online without learning the diagnosis. The patient sees who checked it and when, and decides whether to share work restrictions.

Two certificates, one issued for depression and one for the flu, look the same to a checker apart from the patient's initials and the certificate number. The page has no field for the illness, and the database has no column for it.

This is a hackathon prototype. The clinic, the doctor, the license number and the patients are made up. Don't enter real health information.

## Try it

Open https://sapat.h-847.workers.dev. Every visitor gets a private practice clinic with made-up patients, and it's cleared after 7 days.

- `/try` puts HR's page beside the patient's page.
- `/desk` is the doctor's desk, where you issue and cancel certificates.
- `/v/` checks a certificate by its number.

## Run it

You need Node 22 and Wrangler 4.36 or newer. Put a random `DESK_KEY` in `.dev.vars` first. It signs the cookies, and it's the passphrase for the clinic desk at `/desk?clinic`.

```
npm run db
npm run dev
npm test
```

Open http://localhost:8790. The test needs the dev server running.

## How it handles privacy

- The doctor's browser keeps the diagnosis. The server never receives it.
- The database does hold the patient's name, dates, purpose and work restrictions.
- A checker sees initials, dates, purpose, doctor, license number and clinic. They can type the name on their copy to see if it matches, with five tries.
- Each checker needs the patient's approval to see work restrictions, and the patient can take it back.
- Only the desk that issued a certificate can cancel it.

## What it can't do yet

- Checkers type their own company name, and nobody verifies it.
- The check never reads the paper. A person still has to compare the dates.
- HR can look up the doctor's name and guess the specialty.
- The clinic desk has one shared passphrase, not an account per doctor.

## License

Original code is MIT licensed, see LICENSE. The QR code library in `public/qrcode.js` is by Kazuhiko Arase (MIT). IBM Plex Sans in `public/fonts` is by IBM, under the SIL Open Font License 1.1 (see `public/fonts/OFL.txt`).
