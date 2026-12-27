# Bloxx — Fruit Still-Life 3D Gallery

Interactive, infinitely looping 3D painting gallery built with React, Vite, TypeScript, Tailwind CSS, Three.js / React Three Fiber, and GSAP.

The repository is structured into separate `frontend/` and `backend/` directories so each can be deployed independently on Vercel.

## Project Structure

```text
.
├── .gitignore
├── README.md
├── frontend/                       # Complete Bloxx 3D Gallery (Vite + React + TS)
│   ├── index.html                  # Entry HTML, metadata, fonts & Bloxx icons
│   ├── package.json                # Frontend dependencies & scripts
│   ├── package-lock.json
│   ├── tsconfig.json               # TypeScript project references
│   ├── tsconfig.app.json           # App TypeScript config (src/)
│   ├── tsconfig.node.json          # Vite config TypeScript config
│   ├── vite.config.ts              # Vite + Tailwind + Rolldown chunk splitting
│   ├── vercel.json                 # Vercel Vite framework, SPA rewrites & headers
│   ├── .oxlintrc.json              # Oxlint configuration
│   ├── public/
│   │   ├── manifest.webmanifest    # Web app manifest referencing Bloxx icons
│   │   ├── artworks/               # 12 gallery painting JPEGs (4:5, 800×1000)
│   │   └── brand/                  # Bloxx logo, favicons & app icons
│   └── src/
│       ├── main.tsx                # React root mount
│       ├── app/
│       │   └── App.tsx             # Root app shell, routing, state & WebGL canvas
│       ├── components/
│       │   ├── commerce/
│       │   │   └── BagDrawer.tsx   # Shopping bag drawer & mock checkout flow
│       │   ├── gallery/
│       │   │   ├── CorridorHUD.tsx # Active painting title, zone & navigation HUD
│       │   │   └── DetailPanel.tsx # Artwork details, live size & frame controls
│       │   ├── layout/
│       │   │   ├── LoadingOverlay.tsx # Initial texture/gallery preloader overlay
│       │   │   └── TopNav.tsx      # Navigation header with Bloxx brand mark
│       │   └── pages/
│       │       ├── AdminPage.tsx   # Artwork upload, palette extraction & curation
│       │       ├── InfoOverlays.tsx # Artists, Framing, Journal & Visit views
│       │       └── ListView.tsx    # Filterable 2D catalog index
│       ├── data/
│       │   ├── artworks.ts         # Built-in artworks, sizes, frames & pricing
│       │   └── journal.ts          # Journal essays & gallery visitor info
│       ├── services/
│       │   └── customStore.ts      # IndexedDB persistence & image compression
│       ├── styles/
│       │   └── index.css           # Tailwind entry, font tokens & utility styles
│       └── three/
│           ├── ArtworkFrame.tsx    # 3D canvas, procedural moulding & wall plaque
│           ├── CameraRig.tsx       # Scroll loop, focus transitions & touch camera
│           ├── GalleryScene.tsx    # Curved walls, lighting, terrazzo & color spill
│           ├── curveMath.ts        # Asymmetric closed ~118 m loop math & geometry
│           ├── perf.ts             # Adaptive desktop/mobile GPU quality profile
│           └── textures.ts         # Procedural terrazzo, frame, bump & plaque maps
└── backend/                        # Reserved empty directory for future API service
    └── .gitkeep
```

## Local Development (Frontend)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### Frontend Scripts (run inside `frontend/`)

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `frontend/dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run Oxlint checks across `frontend/` |

### Frontend Routes

- `/` — Infinite 3D Gallery corridor
- `/admin` (or `#/admin`) — Admin Studio for uploading, editing, hiding, and reordering artworks (persisted locally in IndexedDB)
- `/list` (or `#/list`) — Filterable catalog index

## Deploying Separately on Vercel

Create **two** Vercel projects connected to this same GitHub repository:

### 1. Frontend Vercel Project
- **Root Directory:** `frontend`
- **Framework Preset:** `Vite` (configured in `frontend/vercel.json`)
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

`frontend/vercel.json` handles SPA rewrites for direct visits to `/admin` and `/list`, immutable caching for hashed `/assets/*`, cache headers for `/artworks/*` and `/brand/*`, and standard security headers.

### 2. Backend Vercel Project (when ready)
- **Root Directory:** `backend`
- Currently empty (contains only `.gitkeep`). Add your backend service (e.g. `api/` serverless functions or Node/Express app) and `backend/vercel.json` when you are ready to deploy the backend separately.
