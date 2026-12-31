import os
import json
from pathlib import Path
from datetime import datetime

ROOT = Path.cwd()
index_path = ROOT / "index.html"

# 1. Scan C:\AfterHours3D\models, textures, and images_2d\thumbs to build exact asset_map.json
models_list = []
textures_list = []
thumbnails_map = {}

thumbs_dir = ROOT / "images_2d" / "thumbs"
if thumbs_dir.exists():
    for t in thumbs_dir.rglob("*"):
        if t.is_file() and t.suffix.lower() in (".webp", ".jpg", ".jpeg", ".png"):
            rel_t = str(t.relative_to(ROOT)).replace("\\", "/")
            thumbnails_map[t.stem.lower()] = rel_t

models_dir = ROOT / "models"
if models_dir.exists():
    for m in sorted(models_dir.rglob("*.glb")):
        if m.is_file():
            rel = str(m.relative_to(ROOT)).replace("\\", "/")
            cat = str(m.parent.relative_to(ROOT)).replace("\\", "/")
            thumb = thumbnails_map.get(m.stem.lower(), "")
            models_list.append({
                "name": m.stem.replace("_", " ").title(),
                "file": m.name,
                "category": cat,
                "path": rel,
                "thumb": thumb
            })

textures_dir = ROOT / "textures"
if textures_dir.exists():
    for tx in sorted(textures_dir.rglob("*")):
        if tx.is_file() and tx.suffix.lower() in (".webp", ".jpg", ".jpeg", ".png"):
            rel = str(tx.relative_to(ROOT)).replace("\\", "/")
            cat = str(tx.parent.relative_to(ROOT)).replace("\\", "/")
            textures_list.append({
                "name": tx.stem.replace("_", " ").title(),
                "file": tx.name,
                "category": cat,
                "path": rel
            })

asset_map_data = {
    "generated_at": datetime.now().isoformat(timespec="seconds"),
    "stats": {
        "models_total": len(models_list),
        "textures_total": len(textures_list),
        "thumbnails_total": len(thumbnails_map)
    },
    "models": models_list,
    "textures": textures_list,
    "thumbnails": thumbnails_map
}

(ROOT / "asset_map.json").write_text(json.dumps(asset_map_data, indent=2), encoding="utf-8")
print(f"Rebuilt asset_map.json -> {len(models_list)} .glb models, {len(textures_list)} textures, {len(thumbnails_map)} thumbnails!")

# 2. Patch index.html to auto-reconnect PeerJS when switching between Wi-Fi & Cellular Data
if index_path.exists():
    html = index_path.read_text(encoding="utf-8")
    wifi_reconnect_patch = """
<script>
(function() {
  function reconnectOnNetworkSwitch() {
    try {
      const saved = JSON.parse(localStorage.getItem("afterHoursSavedRoom") || "null");
      if (!saved || !saved.code || typeof NetSync !== "object") return;
      // Tear down stale WebRTC socket from old IP and re-dial on new Wi-Fi/Cellular IP
      if (NetSync.peer && !NetSync.peer.destroyed) {
        try { NetSync.peer.destroy(); } catch (e) {}
      }
      NetSync.conn = null;
      NetSync.code = saved.code;
      NetSync.role = saved.role || "guest";
      NetSync.wantReconnect = true;
      setTimeout(() => {
        if (saved.role === "host" && typeof openHostPeerWithCode === "function") {
          openHostPeerWithCode(saved.code);
        } else if (saved.role === "guest") {
          const inp = document.getElementById("joinRoomInput") || document.getElementById("roomCodeInput");
          if (inp) inp.value = saved.code;
          if (typeof joinTwoPhoneRoom === "function") joinTwoPhoneRoom();
        }
      }, 1500);
    } catch (e) {}
  }

  window.addEventListener("online", reconnectOnNetworkSwitch);
  if (navigator.connection && typeof navigator.connection.addEventListener === "function") {
    navigator.connection.addEventListener("change", reconnectOnNetworkSwitch);
  }
})();
</script>
"""
    if "reconnectOnNetworkSwitch" not in html:
        html = html.replace("</body>", wifi_reconnect_patch + "\n</body>", 1)
        index_path.write_text(html, encoding="utf-8")
        print("Added Wi-Fi / Cellular network-switch auto-reconnect to index.html!")
