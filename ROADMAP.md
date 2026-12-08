# Roadmap

Ideas for after 0.4, in no fixed order. Nothing here is promised; open an issue to discuss one.

- **Mirror mode.** The app follows the device's screen: whatever the FM-1 shows, the app shows bigger. It was in 0.3
  and left in 0.4 for Extended mode; it may come back with a firmware of our own.
- **A firmware of our own** for the FM-1, built with the app in mind (for example, what Mirror mode needs).
- **Full backup and restore** of the FM-1's sections and settings, over the backup protocol (`BK_LIST`, `BK_GET`,
  `BK_PUT`) the song order already uses: save the whole device to a file and put it back.
- **More languages** besides English and Spanish (every string already goes through `t()`; a language is a table
  like `src/i18n/es.js` and `src/i18n/help-es.js`).
- **macOS and iOS** apps.
- **Signed Windows builds** (needs a code-signing certificate) and **publishing on the Play Store**.
- **Other design languages** than lofisounds' black and white, explored later.
