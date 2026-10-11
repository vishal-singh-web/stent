# Stent - Billing for Distributors

Offline-first desktop billing for area-wise store billing, inventory, payments, printing, and local exports.

## Run

```powershell
npm.cmd run dev
```

## Build

```powershell
npm.cmd run build
```

## Package

```powershell
npm.cmd run dist
```

## Local Files

Stent - Billing for Distributors stores data in a physical SQLite database through Electron's app data folder:

```text
%APPDATA%\Stent\stent.db
```

The app also creates default folders under Documents:

```text
Documents\Stent Backups
Documents\Stent Exports
```

## What Needs Your Input

- Confirm the exact GST/tax fields and invoice wording you want printed.
- Pick the real printer name for silent printing from your Windows printer list.
- Choose whether Legion bills should use the same item quantities for every store or support store-specific quantities.
- Choose the final backup folder, ideally a second drive or synced local folder.
- Provide a logo file if you want it copied into the app profile.

## Current Build

- Electron + React + Vite + Tailwind.
- SQLite via `better-sqlite3`.
- Secure preload IPC with `contextIsolation`, `sandbox`, and `nodeIntegration: false`.
- Onboarding, dashboard, areas, stores, inventory, billing, payment tracking, reports, and settings screens.
- Area rename/delete, store edit/delete, and search/filter controls.
- Configurable item units from Settings.
- Add Item opens as a modal; Inventory keeps stock adjustment on the main screen.
- Legion billing now builds separate store bills inside one area batch, then prints amount summary, product summary, and individual bills.
- Transactional stock deduction during bill generation.
- PDF/Excel report export.
- A4, A5, and 2-inch bill print templates.
- Auto-backup on app close and manual backup from the UI.
