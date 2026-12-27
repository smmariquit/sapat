# Sapat

[Try Mia’s certificate](https://sapat.stimmie.dev/try) in a fictional clinic. Don’t enter real patient data.

Mia needs three days off. Her employer can check the dates without seeing her diagnosis or doctor’s name. Her doctor also recommends avoiding night shifts. Mia chooses whether to share that advice with each browser that asks.

## Where the work copy fits

In [E-Konsulta’s certificate guide](https://www.ekonsultaclinic.ph/blog/online-medical-certificates-in-the-philippines-a-complete-guide-2025-update/), the doctor decides whether to issue a certificate in Step 3. In Step 4 the patient decides how to send it. The proposed addition to the [patient portal](https://ekonsultaclinic.ph/) is a work copy beside the original. The doctor still sets the dates. This demo runs independently.

[OneHRIS](https://onehris.ph/Help/file-a-leave-request-employee-portal) lets HR and the leave approver see an attached PDF. The approver could be Mia’s supervisor. Both can check the dates. Permission to read her shift note stays separate.

## Try the same attachment twice

In Mia’s view, choose **Print or save as PDF**. In the print dialog, save the work copy as a PDF. Open its **Check the clinic record** link in two separate browser profiles, or try the two roles in the demo.

1. Choose **Check as HR**, then **Ask about shifts and duties**.
2. Read the preview on Mia’s side and choose **Share**. HR sees “No night shifts”.
3. Switch to **Manager** and choose **Check as manager**. The certificate number stays the same. The manager has to ask separately.
4. Switch back to **HR**. Choose **Stop sharing** on Mia’s side. Watch the note disappear.

The demo simulates two browsers with separate keys. You can also open the QR link in another browser to check the result. The [practice desk](https://sapat.stimmie.dev/desk) issues and cancels sample certificates. Each visitor gets a separate practice desk. New practice sessions clean up records older than seven days.

## What the check proves

The code retrieves a clinic record. Compare dates yourself. The optional name check compares normalized words and allows a middle initial for two-part names. It allows five attempts per browser. This demo doesn’t authenticate a doctor or prove a paper copy is genuine.

- The work copy shows the full name. The verification page shows initials. Both show the dates, purpose, clinic, issue date and certificate number.
- Only the private patient view shows the doctor’s name and license. The print layout excludes them. A clinic name or a shared restriction can still give clues.
- The database holds names, dates, purpose, work restrictions and check activity. There’s no diagnosis field. The practice desk uses fictional chart examples from a public JavaScript file.
- Permission belongs to a browser key, not a verified person. Checkers supply their own labels. Sharing a browser profile shares access. Screenshots and saved copies can outlast permission.
- The page checks for updates every two seconds while visible. Reloads within a minute and background refreshes within an hour don’t create extra views.
- The issuing desk has the private patient link. A real deployment would need separate patient authentication, clinician accounts and verified employers. No employer has piloted this workflow.

## Run locally

Use Node 22 and Wrangler 4.90 or newer. Set a random local DESK_KEY in .dev.vars. It signs desk cookies and serves as the clinic passphrase at /desk?clinic. Keep the file private.

```
npm run db
npm run dev
```

Open http://localhost:8790 and run `npm test` in a second terminal. Tests use the local development database by default.

## Credits

The original code is MIT licensed. See LICENSE. The QR code library in public/qrcode.js is by Kazuhiko Arase (MIT). IBM Plex Sans is by IBM (SIL Open Font License 1.1, public/fonts/OFL.txt).

[Makati City Lights by jopetsy](https://commons.wikimedia.org/wiki/File:Makati_City_Lights_(Jopet_Sy)_-_Flickr.jpg) is [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The site uses a WebP conversion cropped to fit the screen.

The role selector adapts [Shipbits Goo Tabs](https://github.com/cadornajansen/shipbits/tree/a30e304bd75baf7efec694c3e6d6b2f6c25a8428/registry/components/goo-tabs) to native browser animation. The buttons use Shipbits Graphite materials. The Mono icons come from the same project. See [the MIT notice](SHIPBITS-LICENSE.txt).
