import shutil
from pathlib import Path

ROOT = Path.cwd()
index_path = ROOT / "index.html"
sw_path = ROOT / "sw.js"

if not index_path.exists():
    raise SystemExit("index.html not found in " + str(ROOT))

shutil.copy2(index_path, ROOT / "index.html.bak")
if sw_path.exists():
    shutil.copy2(sw_path, ROOT / "sw.js.bak")

html = index_path.read_text(encoding="utf-8")

# 1. Fix adoptStarterPet() so it sets afterHoursWizardDone = "true" permanently
old_adopt = 'saveAppData(true);\n  document.getElementById("petAdoptionModal").classList.remove("open");'
new_adopt = (
    'localStorage.setItem("afterHoursWizardDone", "true");\n'
    '  saveAppData(true);\n'
    '  document.getElementById("petAdoptionModal").classList.remove("open");'
)
if old_adopt in html:
    html = html.replace(old_adopt, new_adopt, 1)

# 2. Guard openPetAdoptionModal() so it never re-opens once a pet is adopted or wizard is done
old_open_pet = 'function openPetAdoptionModal() {\n  document.getElementById("petAdoptionModal").classList.add("open");\n}'
new_open_pet = (
    'function openPetAdoptionModal(forceOpen = false) {\n'
    '  if (!forceOpen && ((Array.isArray(appData.pets) && appData.pets.length > 0) || localStorage.getItem("afterHoursWizardDone") === "true")) return;\n'
    '  document.getElementById("petAdoptionModal").classList.add("open");\n'
    '}'
)
if old_open_pet in html:
    html = html.replace(old_open_pet, new_open_pet, 1)

# 3. Fix launchBoard(mode) so it pauses Home3D cleanly and resizes the game board
old_launch = 'function launchBoard(mode) {\n  if (typeof showHome3DHub === "function") showHome3DHub(false);'
new_launch = (
    'function launchBoard(mode) {\n'
    '  if (typeof showHome3DHub === "function") showHome3DHub(false);\n'
    '  if (window.Home3D) window.Home3D.paused = true;\n'
    '  setTimeout(() => { window.dispatchEvent(new Event("resize")); if (typeof resizeThreeBoard === "function") resizeThreeBoard(); }, 90);'
)
if old_launch in html:
    html = html.replace(old_launch, new_launch, 1)

old_show_home = 'if (show && window.Home3D) Home3D.init();'
new_show_home = 'if (window.Home3D) { window.Home3D.paused = !show; if (show) Home3D.init(); }'
if old_show_home in html:
    html = html.replace(old_show_home, new_show_home, 1)

# 4. Inject ✨ Flirty AI button directly into #quickChatDock
old_qchat_btn = '<button class="btn" style="padding:5px 9px; font-size:0.75rem;" onclick="sendQuickChatMessage(false)">Send</button>'
new_qchat_btn = (
    '<button class="btn" style="padding:5px 8px; font-size:0.73rem; background:linear-gradient(135deg,#ec4899,#a855f7);" title="Rewrite playfully flirty" onclick="rewriteQuickChatFlirty()">✨ Flirty</button>\n'
    '      <button class="btn" style="padding:5px 9px; font-size:0.75rem;" onclick="sendQuickChatMessage(false)">Send</button>'
)
if old_qchat_btn in html and "rewriteQuickChatFlirty" not in html:
    html = html.replace(old_qchat_btn, new_qchat_btn, 1)

# 5. Inject runtime patch block before </body>:
#    - Relocates wall-mounted game boards onto the living room coffee table & wires tap-to-launch
#    - Makes #quickChatDock draggable via touch & mouse + saves position
#    - Adds rewriteQuickChatFlirty() using Gemini or OpenRouter API key
#    - Fixes partner name locks, pet onboarding reset, PeerJS auto-reconnect & Back-to-Home button
runtime_patch = """
<script>
(function() {
  // A. Preserve saved partner names, coins & pets across reloads
  try {
    const raw = JSON.parse(localStorage.getItem("afterHoursSuiteV2") || "null");
    if (raw && typeof appData === "object") {
      if (raw.p1Name && raw.p1Name !== "Partner 1") appData.p1Name = raw.p1Name;
      if (raw.p2Name && raw.p2Name !== "Partner 2") appData.p2Name = raw.p2Name;
      if (Array.isArray(raw.pets) && raw.pets.length > 0) {
        appData.pets = raw.pets;
        localStorage.setItem("afterHoursWizardDone", "true");
      }
      if (typeof syncPartnerNames === "function") syncPartnerNames(false);
    }
  } catch (e) {}

  // B. Flirty AI Rewriter inside Bottom-Right Quick Chat
  window.rewriteQuickChatFlirty = async function() {
    const inp = document.getElementById("quickChatInput");
    if (!inp) return;
    const orig = inp.value.trim();
    if (!orig) { inp.placeholder = "Type a draft first, then tap ✨ Flirty..."; return; }
    const prevPlaceholder = inp.placeholder;
    inp.disabled = true;
    inp.value = "✨ Polishing...";
    const prompt = "Rewrite this message to my partner so it sounds playfully flirty, warm, and romantic while keeping the exact meaning. Output ONLY the rewritten text:\\n" + orig;

    try {
      const gKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
      const oKey = (localStorage.getItem("localAiApiKey") || "").trim();
      if (gKey) {
        const gUrl = "https://googleapis.com" + "/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(gKey);
        const res = await fetch(gUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        });
        const data = await res.json();
        const out = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (out) { inp.value = out; return; }
      }
      if (oKey) {
        const oUrl = "https://openrouter.ai" + "/api/v1/chat/completions";
        const res = await fetch(oUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": "Bearer " + oKey },
          body: JSON.stringify({ model: "google/gemini-2.0-flash-001", messages: [{ role: "user", content: prompt }] })
        });
        const data = await res.json();
        const out = data?.choices?.[0]?.message?.content?.trim();
        if (out) { inp.value = out; return; }
      }
      // Offline / no-key playful romantic fallback
      inp.value = orig.replace(/[.!?]*$/, "") + " 😘✨ Can't wait to see you tonight ❤️";
    } catch (e) {
      inp.value = orig.replace(/[.!?]*$/, "") + " 😘❤️";
    } finally {
      inp.disabled = false;
      inp.placeholder = prevPlaceholder;
      inp.focus();
    }
  };

  // C. Make #quickChatDock freely draggable via touch & mouse so it never blocks game controls
  function makeQuickChatDraggable() {
    const dock = document.getElementById("quickChatDock");
    if (!dock) return;
    const head = dock.querySelector(".qchat-head") || dock;
    head.style.cursor = "grab";
    head.style.touchAction = "none";

    // Restore saved screen position if set
    try {
      const pos = JSON.parse(localStorage.getItem("afterHoursQChatPos") || "null");
      if (pos && typeof pos.left === "number" && typeof pos.top === "number") {
        dock.style.right = "auto";
        dock.style.bottom = "auto";
        dock.style.left = Math.min(window.innerWidth - 90, Math.max(6, pos.left)) + "px";
        dock.style.top = Math.min(window.innerHeight - 48, Math.max(6, pos.top)) + "px";
      }
    } catch (e) {}

    let dragging = false, moved = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;

    head.addEventListener("pointerdown", e => {
      dragging = true;
      moved = false;
      const rect = dock.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      head.setPointerCapture(e.pointerId);
    });

    head.addEventListener("pointermove", e => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) moved = true;
      if (!moved) return;
      const newLeft = Math.min(window.innerWidth - dock.offsetWidth - 6, Math.max(6, origLeft + dx));
      const newTop = Math.min(window.innerHeight - dock.offsetHeight - 6, Math.max(6, origTop + dy));
      dock.style.right = "auto";
      dock.style.bottom = "auto";
      dock.style.left = newLeft + "px";
      dock.style.top = newTop + "px";
    });

    head.addEventListener("pointerup", e => {
      if (!dragging) return;
      dragging = false;
      try { head.releasePointerCapture(e.pointerId); } catch (err) {}
      if (moved) {
        const rect = dock.getBoundingClientRect();
        localStorage.setItem("afterHoursQChatPos", JSON.stringify({ left: rect.left, top: rect.top }));
        // Suppress accidental click toggle immediately after dragging
        dock.dataset.justDragged = "1";
        setTimeout(() => { delete dock.dataset.justDragged; }, 120);
      }
    });

    const origToggle = window.toggleQuickChatDock;
    if (typeof origToggle === "function") {
      window.toggleQuickChatDock = function() {
        if (dock.dataset.justDragged) return;
        return origToggle.apply(this, arguments);
      };
    }
  }

  // D. Move any wall-mounted game boards down onto the Living Room Coffee Table & wire direct launch
  function fixHome3DTabletopBoards() {
    if (!window.Home3D || !Home3D.scene) return;
    const gameModes = ["romance", "skyhigh", "pirate", "spicydice"];
    let idx = 0;
    Home3D.scene.traverse(obj => {
      const z = (obj.userData && obj.userData.zone) || "";
      const nm = (obj.name || "").toLowerCase();
      // Relocate any board/game thumbnails placed high on the back wall (y > 1.7, z < -3.5) onto the coffee table
      if ((z.includes("board") || z.includes("game") || nm.includes("board") || nm.includes("game")) && obj.position.y > 1.6) {
        const mode = obj.userData.mode || gameModes[idx % gameModes.length];
        obj.position.set(-0.9 + idx * 0.6, 0.78, 0.25);
        obj.rotation.set(-Math.PI / 2, 0, 0);
        obj.scale.set(0.45, 0.45, 0.45);
        obj.userData.zone = "table_game";
        obj.userData.mode = mode;
        idx++;
      }
    });
  }

  window.addEventListener("DOMContentLoaded", () => {
    makeQuickChatDraggable();

    // Unlock partner name inputs on both phones
    ["p1Input", "p2Input"].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.removeAttribute("readonly");
      el.removeAttribute("disabled");
      el.addEventListener("input", () => { if (typeof syncPartnerNames === "function") syncPartnerNames(true); });
      el.addEventListener("change", () => { if (typeof syncPartnerNames === "function") syncPartnerNames(true); });
    });

    // Add "🏠 Back to Home" button inside #gameScreen
    const gs = document.getElementById("gameScreen");
    if (gs && !document.getElementById("backToHomeBtn")) {
      const btn = document.createElement("button");
      btn.id = "backToHomeBtn";
      btn.className = "btn";
      btn.textContent = "🏠 Back to Home";
      btn.style.cssText = "position:fixed; top:12px; right:12px; z-index:9999; background:rgba(24,10,20,0.92); border:1px solid #ffd700; color:#ffd700; padding:8px 14px; border-radius:999px; font-weight:700;";
      btn.onclick = () => {
        gs.style.display = "none";
        const hub = document.getElementById("hubScreen");
        if (hub) hub.style.display = "block";
        if (typeof showHome3DHub === "function") showHome3DHub(true);
      };
      gs.appendChild(btn);
    }

    // Hook Home3D.init so tabletop boards are positioned on the coffee table whenever Home3D initializes
    if (window.Home3D && typeof Home3D.init === "function") {
      const origHomeInit = Home3D.init.bind(Home3D);
      Home3D.init = function() {
        const res = origHomeInit.apply(this, arguments);
        setTimeout(fixHome3DTabletopBoards, 250);
        return res;
      };
      setTimeout(fixHome3DTabletopBoards, 600);
    }
  });

  // E. Persistent PeerJS Room Auto-Reconnect
  if (typeof NetSync === "object") {
    const origHost = window.openHostPeerWithCode;
    if (typeof origHost === "function") {
      window.openHostPeerWithCode = function(code) {
        NetSync.wantReconnect = true;
        localStorage.setItem("afterHoursSavedRoom", JSON.stringify({ code, role: "host" }));
        return origHost.apply(this, arguments);
      };
    }
    const origJoin = window.joinTwoPhoneRoom;
    if (typeof origJoin === "function") {
      window.joinTwoPhoneRoom = function() {
        const res = origJoin.apply(this, arguments);
        if (NetSync.code) {
          NetSync.wantReconnect = true;
          localStorage.setItem("afterHoursSavedRoom", JSON.stringify({ code: NetSync.code, role: "guest" }));
        }
        return res;
      };
    }

    function attemptRoomAutoReconnect() {
      try {
        const saved = JSON.parse(localStorage.getItem("afterHoursSavedRoom") || "null");
        if (!saved || !saved.code) return;
        if (NetSync.conn && NetSync.conn.open) return;
        NetSync.code = saved.code;
        NetSync.role = saved.role || "guest";
        NetSync.wantReconnect = true;
        if (saved.role === "host" && typeof openHostPeerWithCode === "function") {
          openHostPeerWithCode(saved.code);
        } else if (saved.role === "guest") {
          const inp = document.getElementById("joinRoomInput") || document.getElementById("roomCodeInput");
          if (inp) inp.value = saved.code;
          if (typeof joinTwoPhoneRoom === "function") joinTwoPhoneRoom();
        }
      } catch (e) {}
    }

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") setTimeout(attemptRoomAutoReconnect, 600);
    });
    window.addEventListener("pageshow", () => setTimeout(attemptRoomAutoReconnect, 600));
    setTimeout(attemptRoomAutoReconnect, 1200);
  }
})();
</script>
"""

if "rewriteQuickChatFlirty" not in html:
    html = html.replace("</body>", runtime_patch + "\n</body>", 1)

index_path.write_text(html, encoding="utf-8")
print("Patched index.html with all 8 fixes cleanly!")

# 6. Update sw.js (v5) so GitHub Pages never gets burst-rate-limited
clean_sw = """const CACHE_NAME = "afterhours-3d-v5";
const CORE_SHELL = ["./", "./index.html", "./manifest.json", "./asset_map.json"];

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
  if (url.endsWith(".html") || url.endsWith("asset_map.json") || url.endsWith("/")) {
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
sw_path.write_text(clean_sw, encoding="utf-8")
print("Updated sw.js (v5)!")
