import re
import shutil
from pathlib import Path

ROOT = Path.cwd()
index_path = ROOT / "index.html"
sw_path = ROOT / "sw.js"

if not index_path.exists():
    raise SystemExit("index.html not found in " + str(ROOT))

# 1. Backup original index.html first
shutil.copy2(index_path, ROOT / "index.html.monolith.bak")
html = index_path.read_text(encoding="utf-8")

css_dir = ROOT / "css"
js_dir = ROOT / "js"
css_dir.mkdir(exist_ok=True)
js_dir.mkdir(exist_ok=True)

# 2. Extract inline <style> blocks into css/styles.css
styles = re.findall(r"<style[^>]*>(.*?)</style>", html, flags=re.DOTALL | re.IGNORECASE)
if styles:
    combined_css = "\n\n/* === SPLIT STYLES === */\n\n".join(s.strip() for s in styles)
    (css_dir / "styles.css").write_text(combined_css + "\n", encoding="utf-8")
    html = re.sub(r"<style[^>]*>.*?</style>", "", html, flags=re.DOTALL | re.IGNORECASE)
    html = html.replace("</head>", '  <link rel="stylesheet" href="./css/styles.css" />\n</head>', 1)
    print(f"Extracted CSS -> css/styles.css ({len(combined_css.splitlines())} lines)")

# 3. Extract inline <script> blocks (without src= attribute) into modular js/ files
inline_scripts = []
def collect_inline_script(match):
    attrs = match.group(1) or ""
    body = match.group(2) or ""
    if "src=" in attrs.lower() or not body.strip():
        return match.group(0)
    inline_scripts.append(body.strip())
    return "<!-- INLINE_SCRIPT_PLACEHOLDER -->"

html_with_markers = re.sub(r"<script([^>]*)>(.*?)</script>", collect_inline_script, html, flags=re.DOTALL | re.IGNORECASE)

if inline_scripts:
    full_js = "\n\n// ==========================================\n\n".join(inline_scripts)

    # Split into logical domain chunks at top-level function/const boundaries
    lines = full_js.splitlines()
    chunks = []
    current = []
    for line in lines:
        current.append(line)
        # Break cleanly at top-level function/const boundaries once chunk reaches ~420 lines
        if len(current) >= 420 and (line.startswith("function ") or line.startswith("const ") or line.startswith("/* ---")):
            last = current.pop()
            chunks.append("\n".join(current))
            current = [last]
    if current:
        chunks.append("\n".join(current))

    script_tags = []
    for idx, chunk in enumerate(chunks, start=1):
        mod_name = f"module_{idx:02d}.js"
        # Give descriptive names based on content
        if "loadScript" in chunk and idx == 1:
            mod_name = "01_boot_and_state.js"
        elif "NetSync" in chunk or "openHostPeerWithCode" in chunk:
            mod_name = f"{idx:02d}_netsync_and_chat.js"
        elif "Home3D" in chunk:
            mod_name = f"{idx:02d}_home3d_scene.js"
        elif "Engine3D" in chunk:
            mod_name = f"{idx:02d}_board_games_3d.js"
        elif "openPetAdoptionModal" in chunk or "adoptStarterPet" in chunk:
            mod_name = f"{idx:02d}_pets_and_wardrobe.js"

        (js_dir / mod_name).write_text(chunk + "\n", encoding="utf-8")
        script_tags.append(f'<script src="./js/{mod_name}"></script>')
        print(f"Created -> js/{mod_name} ({len(chunk.splitlines())} lines)")

    # Replace first placeholder with ordered <script> tags and remove remaining placeholders
    tag_block = "\n".join(script_tags)
    html_final = html_with_markers.replace("<!-- INLINE_SCRIPT_PLACEHOLDER -->", tag_block, 1)
    html_final = html_final.replace("<!-- INLINE_SCRIPT_PLACEHOLDER -->", "")
    index_path.write_text(html_final, encoding="utf-8")
    print(f"Updated index.html -> now {len(html_final.splitlines())} clean HTML lines!")

# 4. Update sw.js (v6) so modular css/ and js/ files always stay fresh
if sw_path.exists():
    sw_v6 = """const CACHE_NAME = "afterhours-3d-v6";
const CORE_SHELL = ["./", "./index.html", "./manifest.json", "./asset_map.json", "./css/styles.css"];

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(CORE_SHELL)).catch(() => {})
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = event.request.url;
  if (url.endsWith(".html") || url.endsWith(".js") || url.endsWith(".css") || url.endsWith("asset_map.json") || url.endsWith("/")) {
    event.respondWith(
      fetch(event.request).then(res => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(event.request, copy));
        return res;
      }).catch(() => caches.match(event.request))
    );
  }
});
"""
    sw_path.write_text(sw_v6, encoding="utf-8")
    print("Updated sw.js (v6) to support modular css/ and js/ files!")
