# AfterHours 3D workspace instructions

## Project overview

AfterHours 3D is a browser-based couples suite and PWA. It is not a bundled/npm application: `index.html` loads classic JavaScript files and CSS directly, and the app runs from static files (preferably through a local HTTP server).

Primary features include partner check-ins, chat and two-phone synchronization, shared lists and memories, a Love Coin economy, card decks, and several Three.js 3D experiences such as date-night board games, a garage turntable, a 3D card room, and a character studio.

## Tech stack

- HTML5, CSS, and vanilla JavaScript
- Three.js r128 in `three.min.js`
- `GLTFLoader` and `DRACOLoader`, loaded locally first with CDN fallbacks
- PeerJS for optional two-device synchronization
- Web APIs: `localStorage`, Web Audio, WebGL, Fullscreen, FileReader, and Service Workers
- PWA manifest and `sw.js` service worker
- Python asset-management scripts and Windows batch launchers

There is currently no `package.json`, npm build, TypeScript setup, or test runner. Do not introduce a framework or build tool unless the requested change explicitly requires it.

## Entry point and script load order

- `index.html` is the application shell.
- Styles are in `css/styles.css`.
- Scripts are intentionally loaded in a numbered order:
  - `js/01_boot_and_state.js`
  - `js/module_02.js`
  - `js/03_board_games_3d.js`
  - `js/04_board_games_3d.js`
  - `js/05_netsync_and_chat.js`
  - `js/06_home3d_scene.js`
  - `js/07_netsync_and_chat.js`
  - `js/10_card_room_and_decks.js`
  - `js/11_character_studio.js`
  - `js/12_romantic_monopoly.js`
  - `js/13_visual_polish.js`
- Maintain numeric load dependencies. Shared globals are frequently declared in earlier files and used by later files.
- `index.html` contains a large amount of UI markup and inline event handlers. Keep new UI behavior compatible with this style unless a focused refactor is requested.

## Three.js setup

- Three.js is attached to `window.THREE`.
- `THREE_READY` indicates whether the Three.js dependency loaded.
- Use `getGLTFLoader()` from `01_boot_and_state.js` for the shared GLTF loader.
- Load local `GLTFLoader.js`/`DRACOLoader.js` before CDN fallbacks; the existing dependency loader is in `01_boot_and_state.js`.
- `Engine3D` is the main board/scene engine and is commonly provided or extended by `06_home3d_scene.js` and `12_romantic_monopoly.js`.
- Other Three.js surfaces include the garage turntable, 3D card room, character studio, and store preview renderers.
- Preserve WebGL plus 2D/fallback behavior. Check for `THREE_READY`, loader availability, canvas dimensions, and reduced device capability before adding expensive work.
- Dispose and/or reinitialize scene resources when switching modes, and resize renderers on container or fullscreen changes.
- Three.js r128 uses the legacy global/class API; do not assume modern ES-module imports or r150+ APIs.

## State and synchronization

- The primary in-browser state is `appData`, initialized from `localStorage["afterHoursSuiteV2"]` and defined in `01_boot_and_state.js`.
- Persist state with `saveAppData()`. It also writes to localStorage and optionally sends the state to a connected peer.
- Use the existing p1/p2 conventions for partner-specific data:
  - partner keys are usually `"p1"` and `"p2"`
  - partner names are stored in `appData.p1Name` and `appData.p2Name`
- Card deck state may also use dedicated localStorage keys such as `romanticDeck3D`.
- Peer synchronization uses PeerJS and packet/sync helpers in `05_netsync_and_chat.js` and `07_netsync_and_chat.js`.
- Shared preferred decks and two-phone updates must remain additive where the code explicitly intends non-destructive merging. Do not replace remote/shared lists with local-only lists without a merge requirement.
- API keys and external AI endpoints may be stored in localStorage. Never place secrets in source files or commit real API keys.

## Folder layout

- `index.html`: application markup and script/style includes
- `css/`: application styles
- `js/`: vanilla JavaScript feature modules loaded in numbered order
- `models/`: GLB assets grouped by category
- `images_2d/`: PNG/WebP images, thumbnails, and app icons
- `incoming_images/`: source images awaiting organization
- `Cards/`: default/custom card JSON and card manifests
- `asset_map.json`: generated model/texture/thumbnail asset inventory
- `manifest.json`: PWA manifest
- `sw.js`: service-worker cache shell
- `three.min.js`: local Three.js runtime
- `organize_afterhours.py`: asset conversion and organization tooling
- `run_organizer.bat`: Windows launcher for the asset organizer
- `convert_to_3d.ipynb`: optional conversion notebook/workflow
- backup, repair, scanner, and upgrade scripts are utility scripts at the repository root

## Asset paths and organization

- All browser asset references should use workspace-relative paths beginning with `./`, for example `./models/vehicles/car_default.glb`.
- Default 3D assets are in `models/<category>/<name>.glb`.
- Common model categories include `avatar`, `buildings`, `house`, `vehicles`, `props`, `trees`, `pets`, `clothing_accessories`, `household_items`, and `custom`.
- `ASSET_MANIFEST` in `01_boot_and_state.js` maps logical IDs to GLB and 2D PNG paths.
- Use `asset_map.json` to discover organized model, texture, and thumbnail paths before inventing a new asset key.
- WebP thumbnails are commonly under `images_2d/thumbs/`.
- PWA icons are under `images_2d/shared/`.
- Vehicle and board assets also use category-specific paths under `images_2d/` and `models/`.
- Run `run_organizer.bat` or `python organize_afterhours.py` only when asset organization is the task. Review generated changes, because the utility may convert, copy, rename, or update large numbers of files.

## Coding conventions

- Use vanilla JavaScript, `const`/`let`, optional chaining, template literals, and existing browser-compatible syntax.
- Preserve global-function accessibility for inline `onclick` and form handlers in `index.html`.
- Use descriptive function and DOM-ID names. Existing DOM IDs use mixed camelCase, e.g. `loveCoinsPill`, `realistic3dCanvas`, and `chatMessagesList`.
- Escape user-provided text before injecting it with `innerHTML`; use the existing `escapeHtml()` helper when available.
- Keep new UI markup consistent with the existing CSS variables and `.card`, `.btn`, `.badge`, `.grid-2`, `.tab-view`, and modal classes.
- Prefer small changes within the numbered feature file that owns the behavior.
- Use `try/catch` for optional external dependencies, loaders, audio, storage, WebGL, and network operations, with a visible fallback or existing toast/error mechanism.
- Avoid destructive deck/state updates; merge additive collections and preserve both partners' data.
- Do not log API keys, auth tokens, chat data, or real user state.
- Do not add raw secret-bearing URLs or third-party trackers.
- Update `asset_map.json`, manifests, or cache lists only when asset loading or PWA shell behavior actually changes.

## PWA and service worker

- `manifest.json` defines the installed app identity, icons, theme, and share target.
- `sw.js` is an offline shell/network strategy. Update `CACHE_NAME` when cached shell assets require a forced refresh.
- The core shell includes `index.html`, `manifest.json`, `asset_map.json`, and `css/styles.css`.
- Browser HTML, JS, CSS, and `/` responses are network-first with cache fallback.

## Validation

- There is no automated test suite or package build.
- Use a local HTTP server for verification; WebGL, service workers, and some browser APIs are unreliable or blocked under `file://`.
- Check desktop and mobile layouts, partner p1/p2 state, localStorage persistence, peer sync, WebGL fallback, fullscreen resize, and service-worker updates.
- In the browser console, verify the script load order and `window.THREE`, `THREE_READY`, `Engine3D`, `appData`, and the relevant canvas before reporting a 3D issue.
