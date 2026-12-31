# 100 Day Money Saving Challenge

A mobile-first, installable **Progressive Web App (PWA)** built with **React**, **TypeScript**, and **Vite**. It turns the classic 100-day savings box into an offline-capable digital grid with Indian Rupee (`₹`) formatting and local device storage (`localStorage`).

## Features

- **No backend or login:** All progress and goal settings stay on your device in `localStorage`, with automatic recovery if stored data is missing or corrupted.
- **INR & Exact Grid Formula:** Supports **100-Day** (`₹5,050`–`₹10,00,000`, default `₹2,00,000`) and **52-Week** (`₹1,378`–`₹10,00,000`) challenges with Indian number formatting (`₹2,00,000`). For each tile `n` (`1..N`):
  `amount(n) = round(goal * n * (n + 1) / (N * (N + 1))) - round(goal * n * (n - 1) / (N * (N + 1)))`
  All tiles always sum to the exact goal.
- **Interactive Grid & Progress:** Tap a tile to mark it saved, tap again to undo, filter by `All` / `Remaining` / `Saved`, and track total saved, remaining amount, days done out of 100, progress bar, current streak, weekly total, and projected finish date.
- **Multiple Boxes & Backup/Restore:** Create, rename, switch, and delete separate savings boxes; export a `.json` backup (all boxes) or `.csv` ledger, and restore from `.json`.
- **Pick Today's Amount, Undo & Milestones:** Picks a random unticked tile, highlights it, and smoothly scrolls to it; shows a 5-second Undo toast on tile toggles; celebrates `25%`, `50%`, `75%`, and `100%` milestones; confirms before clearing ticks (`Start over`) or recalculating existing ticks when changing the goal.
- **Responsive Plum & Pink Design:** Light and dark modes, bundled `Bricolage Grotesque` typography with tabular numbers, 5 tiles/row on phones, 10 tiles/row on wider screens, summary beside grid on desktop, `>=48px` touch targets, and visible keyboard focus rings.

---

## Run Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://localhost:5173`).

---

## Run Tests & Typecheck

```bash
npm run typecheck
npm test
```

---

## Build & Preview Offline PWA

Service workers are active in production builds:

```bash
npm run build
npm run preview
```

Open the preview URL in Chrome/Edge/Safari:
- Check **Application → Manifest** and **Service Workers** in DevTools to verify installability and offline asset precaching.
- Toggle **Offline** in DevTools Network tab and reload — the app, fonts (`Bricolage Grotesque`), and your saved progress continue working offline.
- Use **Install app** (desktop address bar) or **Add to Home Screen** (Android/iOS) to install it as a standalone app.

---

## Deploy

The production build outputs static files to `dist/`, which can be deployed to any HTTPS static host (required for PWA service workers):

- **Vercel:** Connect the repo or run `npx vercel --prod` (Build command: `npm run build`, Output directory: `dist`).
- **Netlify:** Connect the repo or run `npx netlify deploy --prod --dir=dist`.
- **Cloudflare Pages:** Build command `npm run build`, output directory `dist`.
