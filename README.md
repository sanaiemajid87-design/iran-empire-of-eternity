# RAZ-E NAGHSH: The Lost Legacy
## A Persian-inspired 3D action-adventure

<div align="center">

### 🎮 [PLAY THE GAME — PLAY IN YOUR BROWSER](https://sanaiemajid87-design.github.io/iran-empire-of-eternity/)

[![Build and deploy](https://github.com/sanaiemajid87-design/iran-empire-of-eternity/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/sanaiemajid87-design/iran-empire-of-eternity/actions/workflows/deploy-pages.yml)
[![Repository](https://img.shields.io/badge/GitHub-Source%20Code-181717?logo=github)](https://github.com/sanaiemajid87-design/iran-empire-of-eternity)

**A cinematic 3D browser adventure inspired by ancient Persian architecture, art, and legends of light and shadow.**

</div>

---

## Play online

**[Open RAZ-E NAGHSH in your browser](https://sanaiemajid87-design.github.io/iran-empire-of-eternity/)**

No installer is required. For the best experience, use an up-to-date desktop version of Chrome or Edge with hardware acceleration enabled. Touch controls are available on supported mobile devices.

> First-time publishing: in the repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**. Then open the **Actions** tab and confirm that **Build and deploy RAZ-E NAGHSH to GitHub Pages** completes successfully. The Play link above becomes available after the deployment finishes.

## About the game

RAZ-E NAGHSH is a third-person 3D action, exploration, and puzzle adventure. It is built with **Three.js / WebGL 2**, procedural materials and textures, and synthesized audio through the **Web Audio API**. The game does not require a backend server or external 3D asset downloads.

### Three playable chapters

1. **The Forgotten Hall** — Explore an underground Achaemenid-inspired palace, discover hidden inscriptions, collect three golden seals, and solve ancient mysteries.
2. **The Mirror Garden** — Explore a Persian garden with turquoise pools, waterfalls, cypress trees, and a light-reflection puzzle.
3. **City of Eternal Darkness** — Cross an obsidian fortress, fight the Ancient Watcher, and ignite the First Flame.

## Controls

| Action | Keyboard / Mouse |
|---|---|
| Move | W, A, S, D or Arrow keys |
| Run | Shift |
| Jump | Space |
| Ancient Light | F |
| Interact / Collect / Read / Rotate mirror | E |
| Light attack | Left click or J |
| Heavy attack | U |
| Block | Right mouse button or K |
| Dodge | Q |
| Pause | Esc or P |
| Mute / Unmute | M |
| Camera | Drag with left mouse button |
| Camera zoom | Mouse wheel |
| Pointer lock (optional) | Double-click while playing |

On touch devices, an on-screen joystick and action buttons are shown automatically.

## Run locally

Requirements: [Bun](https://bun.sh/) or a recent Node.js installation with npm.

Using Bun:

```bash
bun install
bun run dev
```

Open the local URL printed by Vite (the default is `http://localhost:3000`).

Using npm:

```bash
npm install
npm run dev
```

## Build and test

```bash
bun install --frozen-lockfile
bunx tsx --test src/game/rules.test.ts
bun run build
```

The production-ready static website is generated in `dist/`.

## GitHub Pages deployment

Every push to `main` runs the GitHub Actions workflow at `.github/workflows/deploy-pages.yml`. It installs the locked dependencies, runs the game logic tests, builds the production website, and deploys `dist/` to GitHub Pages.

To deploy manually, open **Actions → Build and deploy RAZ-E NAGHSH to GitHub Pages → Run workflow**.

## Technology

- React and TypeScript
- Three.js and WebGL 2
- Vite
- Procedural 3D geometry, materials, and textures
- Web Audio API
- LocalStorage-based save data
- GitHub Actions and GitHub Pages

## Project note

The repository is named **iran-empire-of-eternity**, while the playable game currently uses the title **RAZ-E NAGHSH: The Lost Legacy**. The game is an original, Persian-inspired fictional adventure—not a documentary reconstruction of a specific historical event.

---

**Made with inspiration from the art, architecture, and storytelling heritage of Iran.**
