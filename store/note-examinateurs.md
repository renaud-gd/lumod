# Note pour les examinateurs — 3.6.0

## Version courte (champ « Instructions de test », 500 caractères au plus)

Works only with OrthoADVANCE (access restricted to client practices, no demo account). To see the UI: Options › General › "Configurer Lumod", enter https://exemple-app.orthoadvance.com, then open https://appelant.lumod/?phone=+32470000000. New in 3.6.0: name/date search as you type (page and popup), today's appointment, optional e-mail typo help (Mailcheck 1.1.1, MIT, unmodified). No new permission, no remote code. Requests go only to the user's OrthoADVANCE.

## Version longue (si un champ plus grand est disponible)

> À coller telle quelle dans le champ « Instructions de test » (ou « Notes pour l'examinateur ») du tableau de bord, au moment de l'envoi pour examen. Texte en anglais : c'est la langue des examinateurs. Tout ce qui est entre les deux traits.

---

Lumod only works with OrthoADVANCE, a practice-management software whose access is restricted to client practices, so no demo account can be provided. Without a configured address, the modules that act in OrthoADVANCE stay paused and Lumod acts on no page.

How to see the interface: Options › General › "Set up Lumod" ("Configurer Lumod" in French), enter for example https://exemple-app.orthoadvance.com, then open https://appelant.lumod/?phone=+32470000000. Lumod's caller page appears; the search itself fails without an OrthoADVANCE session.

What is new in 3.6.0:
- The caller page lists every upcoming appointment of each record and highlights today's appointment ("in 20 min"). When a record is opened from the caller page and has an appointment today, a small banner is shown on that OrthoADVANCE page. It is injected with the existing "scripting" permission and only on the configured OrthoADVANCE hosts.
- Search by name or date of birth when the number is unknown, with results shown as the user types (after a short pause, from three letters or a complete date; an outdated search is cancelled). The same search is also available in the toolbar popup (number, name or date of birth). The request goes to the same OrthoADVANCE search page as the phone search, with the user's session, and nowhere else.
- Optional e-mail typo help (off by default, per computer, stored in chrome.storage.local and never synced).

No new permission, no new host, no remote code, no eval, unchanged CSP. The only network requests go to the user's own OrthoADVANCE. No data is sent to the developer or to any third party, and no patient data is stored.

Bundled open-source libraries (local only, nothing downloaded or sent):
- libphonenumber-js 1.13.15 (MIT): vendor/libphonenumber-max.js = bundle/libphonenumber-max.js of the npm package, with only a licence header added and the source-map comment removed.
- Mailcheck 1.1.1 (MIT), new in 3.6.0: vendor/mailcheck.js = src/mailcheck.js of the npm package with only a one-line licence header added. Without its first line, the file's SHA-256 is 97ced48d6351035173cf17127f0f84c3ecb036b36be5c1b3a9272ed9ecfdbc5c, identical to the npm file.

---
