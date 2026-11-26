# Slidepilot

**Для урока:** [короткая инструкция на русском](docs/LESSON_RU.md).

Use your phone as a clicker for a presentation on your computer. The free controls support PDF, PPTX, and PPT files, QR pairing, previous/next controls, and slide progress. Optional Premium adds a presentation pointer, volume, and supported desktop Focus controls. See [release setup](docs/RELEASE.md) before enabling purchases or publishing.

## TL;DR

1. **Upload:** Open the web page on the presentation computer and select or drop a PDF or PowerPoint file.
2. **Pair:** Scan the QR code inside the iOS/Android app. Both devices must be on the same Wi-Fi network.
3. **Present:** Tap left or right on your phone. The computer changes slides immediately. Keyboard arrows also work.
4. **Try without installing the app:** Scan the QR with your phone's regular camera and use the browser clicker page.

## Run locally

Requirements: Node.js 20+, npm, and LibreOffice (`soffice`) for PowerPoint conversion. PDFs work without LibreOffice.

```bash
npm install
npm start
```

Open `http://localhost:3000` on the computer. For the mobile app, in a second terminal:

```bash
cd mobile
npm install
npm start
```

Install Expo Go on your iPhone or Android phone and scan the QR code printed by Expo in the terminal. In Slidepilot, tap **Scan presentation QR** and scan the QR code on the presentation page. On iOS, local network permission may be requested. Your phone and computer must use the same Wi-Fi. If pairing fails, make sure the computer firewall allows inbound connections to port 3000.

For the desktop shell, run `npm run desktop` after installing root dependencies. Native in-app purchases need a development or production build rather than Expo Go. Copy `mobile/.env.example` to `mobile/.env` and set the Supabase and RevenueCat public keys. Copy `.env.example` to `.env` for Premium verification; the server and desktop app load that file on startup. Variables already set in the shell are left unchanged. Free slide controls need none of these credentials.

## Notes

- PowerPoint files are converted to PDF with LibreOffice. Animations and embedded videos do not play in this MVP.
- Uploaded files and pairing sessions are stored in `uploads/` on the presenting computer. A presentation keeps its code after a server restart as long as its PDF remains there. The web server is intended for a trusted local network.
- A session stays active while the server is running. The six-character code is for convenient pairing, not access control for a public deployment.
