# Bloxx — Fruit Still-Life 3D Gallery

Interactive, infinitely looping 3D painting gallery built with React, Vite, TypeScript, Tailwind CSS, Three.js / React Three Fiber, and GSAP. Walk through an ~118 m asymmetric curved white gallery, inspect paintings with live color-spill lighting across the walls and terrazzo floor, customize sizes and frames directly on the wall, manage a shopping bag, and curate custom artworks in the built-in Admin studio.

## Project Structure

The repository root is configured directly as the Vite / Vercel frontend root:

```text
.
├── index.html                  # App entry HTML, metadata, fonts & Bloxx icons
├── package.json                # Dependencies and npm scripts
├── tsconfig.json               # TypeScript project references
├── tsconfig.app.json           # App TypeScript config (src/)
├── tsconfig.node.json          # Vite config TypeScript config
├── vite.config.ts              # Vite + Tailwind + Rolldown chunk configuration
├── vercel.json                 # Vercel Vite framework, SPA rewrites & headers
├── .oxlintrc.json              # Oxlint configuration
├── public/
│   ├── manifest.webmanifest    # Web app manifest referencing Bloxx icons
│   ├── artworks/               # 12 gallery painting JPEGs (4:5, 800×1000)
│   └── brand/                  # Bloxx logo, favicons & app icons
└── src/
    ├── main.tsx                # React root mount
    ├── app/
    │   └── App.tsx             # Root app shell, routing, state & WebGL canvas
    ├── components/
    │   ├── commerce/
    │   │   └── BagDrawer.tsx   # Shopping bag drawer & mock checkout flow
    │   ├── gallery/
    │   │   ├── CorridorHUD.tsx # Active painting title, zone & navigation HUD
    │   │   └── DetailPanel.tsx # Artwork details, live size & frame controls
    │   ├── layout/
    │   │   ├── LoadingOverlay.tsx # Initial texture/gallery preloader overlay
    │   │   └── TopNav.tsx      # Navigation header with Bloxx brand mark
    │   └── pages/
    │       ├── AdminPage.tsx   # Artwork upload, palette extraction & curation
    │       ├── InfoOverlays.tsx # Artists, Framing, Journal & Visit views
    │       └── ListView.tsx    # Filterable 2D catalog index
    ├── data/
    │   ├── artworks.ts         # Built-in artworks, sizes, frames & pricing
    │   └── journal.ts          # Journal essays & gallery visitor info
    ├── services/
    │   └── customStore.ts      # IndexedDB persistence & image compression
    ├── styles/
    │   └── index.css           # Tailwind entry, font tokens & utility styles
    └── three/
        ├── ArtworkFrame.tsx    # 3D canvas, procedural moulding & wall plaque
        ├── CameraRig.tsx       # Scroll loop, focus transitions & touch camera
        ├── GalleryScene.tsx    # Curved walls, lighting, terrazzo & color spill
        ├── curveMath.ts        # Asymmetric closed ~118 m loop math & geometry
        ├── perf.ts             # Adaptive desktop/mobile GPU quality profile
        └── textures.ts         # Procedural terrazzo, frame, bump & plaque maps
```

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/` |
| `npm run preview` | Preview the production `dist/` build locally |
| `npm run lint` | Run Oxlint checks across the codebase |

## Routes

Client-side routing supports both clean paths (via `vercel.json` SPA rewrites) and hash URLs:

- `/` — Infinite 3D Gallery corridor
- `/admin` (or `#/admin`) — Admin Studio for uploading, editing, hiding, and reordering artworks (persisted locally in IndexedDB)
- `/list` (or `#/list`) — Filterable catalog index

## Deploying to Vercel

This project is pre-configured for zero-config deployment on Vercel using the repository root:

- **Root Directory:** `./` (repository root)
- **Framework Preset:** `Vite`
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

`vercel.json` handles SPA rewrites for direct visits to `/admin` and `/list`, immutable caching for hashed `/assets/*`, cache headers for `/artworks/*` and `/brand/*`, and standard security headers.
