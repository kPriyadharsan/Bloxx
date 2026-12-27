<div align="center">
  <img src="frontend/public/brand/logo.png" alt="Bloxx logo" width="76" />
  <h1>Bloxx — 3D Fruit Still-Life Gallery</h1>
  <p>Walk through an infinite looping 3D art gallery, customize painting sizes and frames live on the wall, manage a shopping bag, and upload your own artworks from the built-in Admin Studio.</p>
</div>

![Bloxx 3D Gallery Corridor on Desktop](docs/screenshots/gallery-desktop.jpg)

---

## Features

### 3D Gallery Experience
- **Infinite looping room (~118 m, 33 bays):** A closed, asymmetric white gallery with straight wings, diagonal bevels, pilasters, curved corners, angled skylights, and a procedural terrazzo floor.
- **Dynamic color spill:** Each painting softly spreads its primary, secondary, and floor-bounce colors across the surrounding plaster wall and floor.
- **Smooth scrolling:** Scroll continuously forward or backward with mouse wheel, click-drag, touch swipe with momentum inertia, or keyboard arrows—no sudden jumps between walls.

### Close-Up & Live Customization
- **One-click focus:** Click any painting (or press **Look closer**) to glide straight in front of it.
- **Live wall updates:** Switch **Size** (`40 × 50`, `60 × 75`, `80 × 100 cm`) and **Frame** (`Oak`, `Black`, `White`, `Walnut`, `Brass`, or `No Frame`) and watch the canvas, frame moulding, shadow, plaque, and price update live in 3D.
- **Shopping bag & demo checkout:** Add customized works to the persistent bag drawer, adjust quantities, jump back to any painting in 3D, or step through the simulated reservation checkout (no real payments or card details are collected).

### Catalog, Pages & Admin Studio
- **Exhibition List (`/list`):** Clean 2D catalog grid of all artworks with filters by color mood (`warm`, `cool`, `botanical`, `blush`) and artist.
- **Editorial pages:** Built-in **Artists**, **Framing**, **Journal**, and **Visit** views accessible from the top navigation.
- **Admin Studio (`/admin`):** Upload paintings from your device or paste an image URL, auto-extract wall/floor color spill hues, preview frames live, edit metadata, choose preferred walls, hide/show works, reorder the gallery, or reset to defaults. All custom edits persist locally in **IndexedDB** (with `localStorage` fallback).

### Mobile-First & Performance
- **Both walls visible while scrolling:** Wide portrait corridor framing shows left and right walls together on phones, then smoothly narrows to a distortion-free close-up view when inspecting a painting.
- **No-scroll close-up controls:** **Size**, **Frame**, **Quantity**, **Add to bag**, **← / →**, and **Back to the gallery** stay fixed and visible on compact phones (portrait and landscape).
- **No mobile input auto-zoom:** Checkout and text inputs use `16px` typography on mobile/tablet so browsers stay steady when typing.
- **Lag-free rendering:** Adaptive GPU quality profile (`perf.ts`), capped mobile DPR, shared plaque texture cache, hidden-tab WebGL pause, and zero per-frame React state updates while scrolling.

---

## Screenshots

### Desktop — Close-Up Customizer
Click any artwork to glide directly in front of it and customize its size, frame finish, and quantity live against the gallery wall.

![Desktop Close-Up Size and Frame Customizer](docs/screenshots/detail-desktop.jpg)

### Desktop — Exhibition List (`/list`)
Browse every painting in a responsive grid, filter by palette mood or artist, and jump straight to any work inside the 3D loop.

![Exhibition List Catalog Grid](docs/screenshots/list-desktop.jpg)

### Desktop — Admin Studio (`/admin`)
Upload new images (drag-and-drop or URL), preview frame and color spill live, edit details, hide works, or reorder the entire 33-bay circuit.

![Admin Studio Exhibition Manager](docs/screenshots/admin-studio.png)

### Mobile Views (Portrait)
Both walls stay visible while scrolling, close-up controls stay pinned with zero inner scrolling, and checkout inputs remain crisp without browser auto-zoom.

<table>
  <tr>
    <th align="center">Corridor (Both Walls)</th>
    <th align="center">Close-Up (No Scroll)</th>
    <th align="center">Checkout Drawer</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-corridor.png" alt="Mobile portrait corridor showing both walls" width="240" /></td>
    <td align="center"><img src="docs/screenshots/mobile-detail.png" alt="Mobile portrait close-up with all controls visible" width="240" /></td>
    <td align="center"><img src="docs/screenshots/mobile-checkout.png" alt="Mobile checkout drawer with 16px inputs" width="240" /></td>
  </tr>
</table>

### Mobile View (Landscape)
On short landscape phones, the close-up switches automatically to a side-by-side layout with the full painting on the left and a flush control panel on the right.

![Mobile Landscape Side-by-Side Close-Up](docs/screenshots/mobile-landscape.png)

---

## Controls

| Action | Desktop | Mobile |
| :--- | :--- | :--- |
| Walk through gallery | Mouse wheel, drag, `←` / `→` arrows, or bottom buttons | Swipe up/down/left/right or tap bottom arrows |
| Inspect a painting | Click painting, press `Enter`, or click **Look closer** | Tap painting or tap **Look closer** |
| Step between works | `←` / `→` keys or circle arrow buttons | Circle arrow buttons |
| Return to gallery | Click **Back to the gallery**, click empty wall, or press `Esc` | Tap **Back to the gallery** or tap empty wall |

---

## Routes

Supports both clean URLs (via `frontend/vercel.json` SPA rewrites) and hash URLs:

| Route | View |
| :--- | :--- |
| `/` | Infinite 3D Gallery |
| `/list` (or `#/list`) | Filterable 2D catalog index |
| `/admin` (or `#/admin`) | Admin Studio (local IndexedDB persistence) |

---

## Project Structure

The repo is split into separate `frontend/` and `backend/` folders so each can be deployed independently on Vercel.

```text
.
├── docs/
│   └── screenshots/              # README preview images (excluded from Vercel bundle)
├── frontend/                     # Bloxx 3D web app (Vite + React + TypeScript)
│   ├── index.html                # HTML shell, fonts, viewport & Bloxx icons
│   ├── package.json              # Scripts & dependencies
│   ├── vite.config.ts            # Vite + Tailwind v4 + Rolldown chunk splitting
│   ├── vercel.json               # Vercel Vite config, SPA rewrites & headers
│   ├── public/
│   │   ├── artworks/             # 12 gallery painting JPEGs (4:5, 800×1000)
│   │   ├── brand/                # Bloxx logo, favicons, PWA icons & manifest
│   │   └── manifest.webmanifest
│   └── src/
│       ├── main.tsx              # App entry point
│       ├── app/App.tsx           # State, routing, touch/wheel input & WebGL Canvas
│       ├── components/
│       │   ├── commerce/         # BagDrawer.tsx (bag + demo checkout)
│       │   ├── gallery/          # CorridorHUD.tsx, DetailPanel.tsx
│       │   ├── layout/           # TopNav.tsx, LoadingOverlay.tsx
│       │   └── pages/            # AdminPage.tsx, ListView.tsx, InfoOverlays.tsx
│       ├── data/                 # artworks.ts, journal.ts
│       ├── services/             # customStore.ts (IndexedDB + image compression)
│       ├── styles/               # index.css (Tailwind v4 theme & responsive rules)
│       └── three/                # ArtworkFrame, CameraRig, GalleryScene, curveMath, perf, textures
└── backend/                      # Empty placeholder for future API deployment
    └── .gitkeep
```

---

## Run Locally

Run commands inside `frontend/`:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### Scripts (inside `frontend/`)

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with HMR |
| `npm run build` | Type-check (`tsc -b`) and build to `frontend/dist/` |
| `npm run preview` | Serve the production `dist/` bundle locally |
| `npm run lint` | Run Oxlint checks |

---

## Deploy on Vercel (Separate Projects)

Create two Vercel projects connected to this repository:

### 1. Frontend Project
- **Root Directory:** `frontend`
- **Framework Preset:** `Vite` (configured in `frontend/vercel.json`)
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

`frontend/vercel.json` handles SPA fallback rewrites for `/admin` and `/list`, immutable caching for hashed `/assets/*`, caching for `/artworks/*` and `/brand/*`, and security headers.

### 2. Backend Project (when ready)
- **Root Directory:** `backend`
- Currently empty (contains only `.gitkeep`). Add your API code and `backend/vercel.json` when you are ready to deploy it.

---

## Tech Stack

React 19 · Vite 8 (Rolldown) · TypeScript · Tailwind CSS 4 · Three.js · React Three Fiber · Drei · GSAP · IndexedDB · Oxlint

---

## License

The source code is licensed under the [MIT License](LICENSE). The **Bloxx** name and logo are not covered for reuse.
