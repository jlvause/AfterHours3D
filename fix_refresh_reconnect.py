import re
from pathlib import Path

ROOT = Path.cwd()
index_path = ROOT / "index.html"
js_dir = ROOT / "js"

# 1. Patch js/05_netsync_and_chat.js (or whichever js file defines NetSync) to always save room code & role to localStorage
for js_file in sorted(js_dir.glob("*.js")):
    code_txt = js_file.read_text(encoding="utf-8")
    if "NetSync" in code_txt and "openHostPeerWithCode" in code_txt:
        # Ensure room code & role persist on every host/join call
        code_txt = code_txt.replace(
            "function openHostPeerWithCode(code) {",
            'function openHostPeerWithCode(code) {\n  try { localStorage.setItem("afterHoursSavedRoom", JSON.stringify({ code: String(code).trim().toUpperCase(), role: "host" })); if (window.connectRelayRoom) window.connectRelayRoom(code); } catch(e) {}'
        )
        code_txt = code_txt.replace(
            "function joinTwoPhoneRoom() {",
            'function joinTwoPhoneRoom() {\n  try { const _inp = document.getElementById("joinRoomInput") || document.getElementById("roomCodeInput"); const _c = (_inp && _inp.value || "").trim().toUpperCase(); if (_c) { localStorage.setItem("afterHoursSavedRoom", JSON.stringify({ code: _c, role: "guest" })); if (window.connectRelayRoom) window.connectRelayRoom(_c); } } catch(e) {}'
        )
        js_file.write_text(code_txt, encoding="utf-8")
        print(f"Patched persistent room saving inside {js_file.name}")

# 2. Patch js/07_netsync_and_chat.js (or index.html) so connectRelayRoom is exposed globally and retries until mqtt loads
target_files = list(js_dir.glob("*.js")) + [index_path]
for f in target_files:
    txt = f.read_text(encoding="utf-8")
    if "function connectRelayRoom(code)" in txt and "window.connectRelayRoom" not in txt:
        txt = txt.replace(
            "function connectRelayRoom(code) {",
            "window.connectRelayRoom = function connectRelayRoom(code) {"
        )
        # Retry wakeRelay every 500ms until window.mqtt finishes loading on refresh
        txt = txt.replace(
            "if (!cleanCode || typeof mqtt === \"undefined\") return;",
            "if (!cleanCode) return;\n    if (typeof mqtt === \"undefined\") { setTimeout(() => window.connectRelayRoom(cleanCode), 500); return; }"
        )
        f.write_text(txt, encoding="utf-8")
        print(f"Exposed window.connectRelayRoom & mqtt-ready retry in {f.name}")
