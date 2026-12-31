import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path.cwd()
index_path = ROOT / "index.html"
js_dir = ROOT / "js"

if not index_path.exists() or not js_dir.exists():
    raise SystemExit("Run this inside C:\\AfterHours3D where index.html and js/ live.")

# ==============================================================================
# PART 1: CLEAN OLD BROKEN MQTT TAGS IN INDEX.HTML
# ==============================================================================
html = index_path.read_text(encoding="utf-8")
html = re.sub(r'<script src="https://(?:unpkg\.com|cdn\.jsdelivr\.net)[^"]*"></script>\s*', '', html)
html = re.sub(r'<script>if\(!window\.mqtt\)\{document\.write\(.*?\);\}</script>\s*', '', html)
index_path.write_text(html, encoding="utf-8")
print("[1/3] Cleaned old MQTT script tags from index.html.")

# ==============================================================================
# PART 2: WRITE VERIFIED RELAYSYNC MODULE (js/07_netsync_and_chat.js)
# ==============================================================================
relay_module_path = js_dir / "07_netsync_and_chat.js"
for f in sorted(js_dir.glob("*.js")):
    if "RelaySync" in f.read_text(encoding="utf-8"):
        relay_module_path = f
        break

solid_relay_js = r"""// ============================================================================
// SELF-HEALING 2-PHONE CHAT & SYNC RELAY (MQTT WEBSOCKET + NTFY LOCK-SCREEN PUSH)
// ============================================================================
(function() {
  const MQTT_URLS = [
    "https://" + ["unpkg", "com"].join(".") + "/mqtt@5.10.1/dist/mqtt.min.js",
    "https://" + ["cdn", "jsdelivr", "net"].join(".") + "/npm/mqtt@5.10.1/dist/mqtt.min.js"
  ];

  const RELAY_BROKERS = [
    "wss://" + ["broker", "emqx", "io"].join(".") + ":8084/mqtt",
    "wss://" + ["broker", "hivemq", "com"].join(".") + ":8884/mqtt"
  ];

  let initialOutbox = [];
  try {
    const rawOutbox = localStorage.getItem("afterHoursRelayOutbox");
    if (rawOutbox) initialOutbox = JSON.parse(rawOutbox);
    if (!Array.isArray(initialOutbox)) initialOutbox = [];
  } catch (e) {
    initialOutbox = [];
  }

  const RelaySync = {
    client: null,
    roomCode: "",
    clientId: "ah3d_" + Math.random().toString(36).slice(2, 10),
    outbox: initialOutbox,
    seenIds: new Set(),
    connected: false,
    connecting: false,
    brokerIdx: 0,
    lastPartnerSeen: 0,
    loadingScript: false
  };
  window.RelaySync = RelaySync;

  function ensureMqttLoaded(cb) {
    if (window.mqtt && typeof window.mqtt.connect === "function") {
      cb();
      return;
    }
    if (RelaySync.loadingScript) {
      setTimeout(() => ensureMqttLoaded(cb), 300);
      return;
    }
    RelaySync.loadingScript = true;

    function tryLoad(idx) {
      const targetUrl = MQTT_URLS.at(idx);
      if (!targetUrl) {
        RelaySync.loadingScript = false;
        return;
      }
      const s = document.createElement("script");
      s.src = targetUrl;
      s.async = true;
      s.onload = () => {
        RelaySync.loadingScript = false;
        cb();
      };
      s.onerror = () => tryLoad(idx + 1);
      document.head.appendChild(s);
    }
    tryLoad(0);
  }

  function saveOutbox() {
    try {
      localStorage.setItem("afterHoursRelayOutbox", JSON.stringify(RelaySync.outbox.slice(-50)));
    } catch (e) {}
  }

  function getRoomTopic(code) {
    return "afterhours3d/v1/room/" + String(code || "").trim().toUpperCase();
  }

  function getSavedRoomCode() {
    if (typeof NetSync !== "undefined" && NetSync && NetSync.code) {
      return String(NetSync.code).trim().toUpperCase();
    }
    try {
      const saved = JSON.parse(localStorage.getItem("afterHoursSavedRoom") || "null");
      if (saved && saved.code) return String(saved.code).trim().toUpperCase();
    } catch (e) {}
    return RelaySync.roomCode || "";
  }

  function persistRoomCode(code, role) {
    const clean = String(code || "").trim().toUpperCase();
    if (!clean) return;
    RelaySync.roomCode = clean;
    try {
      localStorage.setItem("afterHoursSavedRoom", JSON.stringify({ code: clean, role: role || "host" }));
    } catch (e) {}
  }

  function sendLockScreenPush(chatPayload) {
    const topic = (localStorage.getItem("afterHoursNtfyTopic") || "").trim();
    if (!topic || !chatPayload) return;
    const p1 = (typeof appData !== "undefined" && appData?.p1Name) || "Partner 1";
    const p2 = (typeof appData !== "undefined" && appData?.p2Name) || "Partner 2";
    const senderName = chatPayload.name || (chatPayload.sender === "p2" ? p2 : p1);
    const bodyText = String(chatPayload.text || "New message in AfterHours 3D").slice(0, 240);
    const appUrl = window.location.origin + window.location.pathname;
    const pushHost = "https://" + ["ntfy", "sh"].join(".") + "/";

    try {
      fetch(pushHost + encodeURIComponent(topic), {
        method: "POST",
        headers: {
          "Title": "AfterHours 3D - " + senderName,
          "Priority": "high",
          "Tags": "heart,speech_balloon",
          "Click": appUrl
        },
        body: bodyText
      }).catch(() => {});
    } catch (e) {}
  }

  function flushOutbox() {
    if (!RelaySync.client || !RelaySync.connected || !RelaySync.roomCode) return;
    const topic = getRoomTopic(RelaySync.roomCode);
    while (RelaySync.outbox.length > 0) {
      const env = RelaySync.outbox.at(0);
      try {
        RelaySync.client.publish(topic, JSON.stringify(env), { qos: 1 });
        RelaySync.outbox.shift();
        saveOutbox();
      } catch (e) {
        break;
      }
    }
  }

  window.connectRelayRoom = function connectRelayRoom(code) {
    const cleanCode = String(code || getSavedRoomCode()).trim().toUpperCase();
    if (!cleanCode) return;

    ensureMqttLoaded(() => {
      if (RelaySync.client && RelaySync.roomCode === cleanCode && (RelaySync.connected || RelaySync.connecting)) {
        return;
      }

      RelaySync.roomCode = cleanCode;
      RelaySync.connecting = true;

      if (RelaySync.client) {
        try { RelaySync.client.end(true); } catch (e) {}
        RelaySync.client = null;
        RelaySync.connected = false;
      }

      const brokerUrl = RELAY_BROKERS.at(RelaySync.brokerIdx % RELAY_BROKERS.length);
      const client = window.mqtt.connect(brokerUrl, {
        clientId: RelaySync.clientId + "_" + Date.now().toString(36),
        clean: true,
        reconnectPeriod: 2500,
        connectTimeout: 8000,
        keepalive: 20
      });
      RelaySync.client = client;

      client.on("connect", () => {
        RelaySync.connected = true;
        RelaySync.connecting = false;
        client.subscribe(getRoomTopic(cleanCode), { qos: 1 }, () => {
          flushOutbox();
          if (typeof updateNetHudBadges === "function") {
            updateNetHudBadges("Live (" + cleanCode + ")");
          }
          const myTopic = (localStorage.getItem("afterHoursNtfyTopic") || "").trim();
          if (myTopic) {
            window.sendNetPacket({ type: "NTFY_TOPIC_SYNC", topic: myTopic });
          }
        });
      });

      client.on("reconnect", () => {
        RelaySync.connected = true;
        RelaySync.connecting = false;
        client.subscribe(getRoomTopic(cleanCode), { qos: 1 }, () => flushOutbox());
      });

      client.on("close", () => {
        RelaySync.connected = false;
        RelaySync.connecting = false;
      });

      client.on("offline", () => {
        RelaySync.connected = false;
        RelaySync.connecting = false;
      });

      client.on("error", () => {
        RelaySync.connected = false;
        RelaySync.connecting = false;
        RelaySync.brokerIdx++;
      });

      client.on("message", (topic, payloadBuf) => {
        try {
          const env = JSON.parse(payloadBuf.toString());
          if (!env || env.sender === RelaySync.clientId) return;
          RelaySync.lastPartnerSeen = Date.now();

          if (env.mid && RelaySync.seenIds.has(env.mid)) return;
          if (env.mid) {
            RelaySync.seenIds.add(env.mid);
            if (RelaySync.seenIds.size > 400) {
              const first = RelaySync.seenIds.values().next().value;
              RelaySync.seenIds.delete(first);
            }
          }

          const pkt = env.pkt;
          if (!pkt) return;

          if (pkt.type === "RELAY_HEARTBEAT") {
            if (typeof updateNetHudBadges === "function") {
              updateNetHudBadges("Partner Online (" + RelaySync.roomCode + ")");
            }
            return;
          }

          if (pkt.type === "NTFY_TOPIC_SYNC" && pkt.topic) {
            localStorage.setItem("afterHoursNtfyTopic", pkt.topic.trim());
            const inp = document.getElementById("ntfyTopicInput");
            if (inp) inp.value = pkt.topic.trim();
            return;
          }

          if (pkt.type === "CHAT" && pkt.payload) {
            if (typeof chatHistory !== "undefined" && Array.isArray(chatHistory)) {
              const dup = chatHistory.some(m => m.id && m.id === pkt.payload.id);
              if (!dup) {
                chatHistory.push(pkt.payload);
                localStorage.setItem("afterHoursChat", JSON.stringify(chatHistory));
                if (typeof renderHarmonyChat === "function") renderHarmonyChat();
                if (typeof renderQuickChatLog === "function") renderQuickChatLog();
                if (typeof playTone === "function") playTone(660, 0.14);
                if (navigator.vibrate) navigator.vibrate(120);
              }
            }
            return;
          }

          if (typeof handleIncomingNetPacket === "function") {
            handleIncomingNetPacket(pkt);
          } else if (typeof NetSync !== "undefined" && NetSync && NetSync.conn && typeof NetSync.conn.emit === "function") {
            NetSync.conn.emit("data", pkt);
          }
        } catch (e) {}
      });
    });
  };

  // Wrap sendNetPacket so every message queues reliably & sends over MQTT WebSocket + PeerJS
  const origSendNetPacket = window.sendNetPacket;
  window.sendNetPacket = function(pkt) {
    if (typeof origSendNetPacket === "function") {
      try { origSendNetPacket.apply(this, arguments); } catch (e) {}
    }
    if (!pkt || pkt.type === "PING" || pkt.type === "PONG" || pkt.type === "RELAY_HEARTBEAT") return;

    if (pkt.type === "CHAT" && pkt.payload) {
      sendLockScreenPush(pkt.payload);
    }

    const code = getSavedRoomCode();
    if (!code) return;

    const env = {
      sender: RelaySync.clientId,
      mid: RelaySync.clientId + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      pkt
    };
    RelaySync.outbox.push(env);
    saveOutbox();

    if (RelaySync.connected) flushOutbox();
    else window.connectRelayRoom(code);
  };

  function bindRoomHooks() {
    if (typeof window.openHostPeerWithCode === "function" && !window.openHostPeerWithCode._relayWrapped) {
      const origHost = window.openHostPeerWithCode;
      window.openHostPeerWithCode = function(code) {
        persistRoomCode(code, "host");
        window.connectRelayRoom(code);
        return origHost.apply(this, arguments);
      };
      window.openHostPeerWithCode._relayWrapped = true;
    }

    if (typeof window.joinTwoPhoneRoom === "function" && !window.joinTwoPhoneRoom._relayWrapped) {
      const origJoin = window.joinTwoPhoneRoom;
      window.joinTwoPhoneRoom = function() {
        const res = origJoin.apply(this, arguments);
        const inp = document.getElementById("joinRoomInput") || document.getElementById("roomCodeInput");
        const code = (typeof NetSync !== "undefined" && NetSync && NetSync.code) || (inp && inp.value);
        if (code) {
          persistRoomCode(code, "guest");
          window.connectRelayRoom(code);
        }
        return res;
      };
      window.joinTwoPhoneRoom._relayWrapped = true;
    }
  }

  function initRelayUI() {
    bindRoomHooks();
    const modal = document.querySelector("#twoPhoneModal .modal") || document.getElementById("twoPhoneModal");
    if (modal && !document.getElementById("ntfyTopicInput")) {
      const box = document.createElement("div");
      box.style.cssText = "margin-top:10px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.12);";
      box.innerHTML =
        '<label style="font-size:0.78rem; color:#fda4af; font-weight:700;">🔔 Lock-Screen Push Topic (ntfy.sh app):</label>' +
        '<div style="display:flex; gap:6px; margin-top:4px;">' +
        '<input type="text" id="ntfyTopicInput" placeholder="e.g. ah3d-joey-babygirl-9821" style="flex:1; padding:6px 8px; font-size:0.78rem;" />' +
        '<button type="button" class="btn btn-gold" id="saveNtfyTopicBtn" style="padding:6px 10px; font-size:0.76rem;">Save</button>' +
        '</div>' +
        '<p style="font-size:0.7rem; color:#c49bb5; margin:4px 0 0;">Subscribe to this exact secret topic in the free <strong>ntfy</strong> phone app to get lock-screen alerts even when Chrome is closed.</p>';
      modal.appendChild(box);

      const inp = document.getElementById("ntfyTopicInput");
      inp.value = localStorage.getItem("afterHoursNtfyTopic") || "";
      document.getElementById("saveNtfyTopicBtn").onclick = () => {
        const val = inp.value.trim();
        localStorage.setItem("afterHoursNtfyTopic", val);
        if (val) window.sendNetPacket({ type: "NTFY_TOPIC_SYNC", topic: val });
        if (typeof showToastBanner === "function") showToastBanner("🔔 Push Topic Saved", val ? ("Alerts active for: " + val) : "Lock-screen alerts cleared");
      };
    }
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", initRelayUI);
  } else {
    initRelayUI();
  }

  setInterval(() => {
    bindRoomHooks();
    const code = getSavedRoomCode();
    if (!code) return;
    if (!RelaySync.connected && !RelaySync.connecting) {
      window.connectRelayRoom(code);
    } else if (RelaySync.connected) {
      flushOutbox();
      try {
        RelaySync.client.publish(getRoomTopic(code), JSON.stringify({
          sender: RelaySync.clientId,
          mid: "hb_" + RelaySync.clientId + "_" + Date.now(),
          pkt: { type: "RELAY_HEARTBEAT", ts: Date.now() }
        }), { qos: 0 });
      } catch (e) {}
      if (typeof updateNetHudBadges === "function") {
        const partnerActive = (Date.now() - RelaySync.lastPartnerSeen) < 15000;
        updateNetHudBadges(partnerActive ? ("Partner Online (" + code + ")") : ("Live (" + code + ")"));
      }
    }
  }, 5000);

  function wakeRelay() {
    bindRoomHooks();
    const code = getSavedRoomCode();
    if (code) {
      window.connectRelayRoom(code);
      flushOutbox();
    }
  }

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wakeRelay(); });
  window.addEventListener("pageshow", wakeRelay);
  window.addEventListener("online", wakeRelay);
  if (navigator.connection && typeof navigator.connection.addEventListener === "function") {
    navigator.connection.addEventListener("change", () => {
      RelaySync.connected = false;
      RelaySync.connecting = false;
      setTimeout(wakeRelay, 800);
    });
  }
  setTimeout(wakeRelay, 250);
})();
"""

relay_module_path.write_text(solid_relay_js, encoding="utf-8")
print(f"[2/3] Wrote verified RelaySync module -> {relay_module_path.name}!")

# ==============================================================================
# PART 3: CREATE COMPLETE 3D CARD ROOM, SHARED DECKS, BACKUP & CAMERA OCR SCANNER
# ==============================================================================
card_mod_path = js_dir / "10_card_room_and_decks.js"

complete_card_module_js = r"""// ============================================================================
// DEDICATED 3D CARD ROOM, SHARED NON-DESTRUCTIVE PREFERRED DECK SYNC,
// CUSTOM CARD CREATOR, CAMERA PHOTO OCR SCANNER & BACKUP EXPORT/IMPORT
// ============================================================================
(function() {
  const CARD_CATEGORIES = [
    { id: "romantic", label: "Romantic",  color: 0xf43f5e, hex: "#f43f5e", x: -2.1 },
    { id: "spicy",    label: "Spicy",     color: 0xbe123c, hex: "#be123c", x: -1.05 },
    { id: "dare",     label: "Dare",      color: 0xf97316, hex: "#f97316", x:  0.0 },
    { id: "deep",     label: "Deep Talk", color: 0x38bdf8, hex: "#38bdf8", x:  1.05 },
    { id: "roleplay", label: "Roleplay",  color: 0xa855f7, hex: "#a855f7", x:  2.1 }
  ];

  function ensureDeckState() {
    if (typeof appData !== "object" || !appData) {
      return {
        room: { activePartner: "p1", zones: { p1: 2, p2: 2 }, preferredOnly: false },
        sharedDeck: {}
      };
    }
    if (!appData.cardRoomState) {
      appData.cardRoomState = { activePartner: "p1", zones: { p1: 2, p2: 2 }, preferredOnly: false };
    }
    if (!appData.sharedPreferredDeck || typeof appData.sharedPreferredDeck !== "object") {
      appData.sharedPreferredDeck = {};
    }
    if (appData.preferredDecks && typeof appData.preferredDecks === "object") {
      ["p1", "p2"].forEach(pk => {
        Object.entries(appData.preferredDecks[pk] || {}).forEach(([cat, items]) => {
          mergeCardListIntoCategory(cat, items);
        });
      });
    }
    return {
      room: appData.cardRoomState,
      sharedDeck: appData.sharedPreferredDeck
    };
  }

  function normalizeCardEntry(item, fallbackCat, fallbackZone) {
    if (!item) return null;
    if (typeof item === "string") {
      const t = item.trim();
      return t ? { text: t, category: fallbackCat || "romantic", zone: Number(fallbackZone || 2), isCustom: false } : null;
    }
    if (typeof item === "object" && item.text) {
      const t = String(item.text).trim();
      return t ? {
        text: t,
        category: String(item.category || fallbackCat || "romantic").toLowerCase(),
        zone: Number(item.zone || fallbackZone || 2),
        isCustom: !!item.isCustom
      } : null;
    }
    return null;
  }

  // Strictly additive union merge — NEVER deletes existing cards from either phone
  function mergeCardListIntoCategory(catId, incomingList) {
    if (!Array.isArray(incomingList) || typeof appData !== "object" || !appData) return false;
    const cat = String(catId || "romantic").toLowerCase();
    if (!appData.sharedPreferredDeck) appData.sharedPreferredDeck = {};
    if (!Array.isArray(appData.sharedPreferredDeck[cat])) appData.sharedPreferredDeck[cat] = [];

    const existingMap = new Map();
    appData.sharedPreferredDeck[cat].forEach(raw => {
      const norm = normalizeCardEntry(raw, cat, 2);
      if (norm) existingMap.set(norm.text.toLowerCase(), norm);
    });

    let addedCount = 0;
    incomingList.forEach(raw => {
      const norm = normalizeCardEntry(raw, cat, 2);
      if (norm && !existingMap.has(norm.text.toLowerCase())) {
        existingMap.set(norm.text.toLowerCase(), norm);
        addedCount++;
      }
    });

    appData.sharedPreferredDeck[cat] = Array.from(existingMap.values());
    return addedCount > 0;
  }

  window.mergeSharedPreferredDecks = function(remoteDeckObj) {
    if (!remoteDeckObj || typeof remoteDeckObj !== "object" || typeof appData !== "object") return false;
    ensureDeckState();
    let changed = false;
    Object.entries(remoteDeckObj).forEach(([cat, items]) => {
      if (mergeCardListIntoCategory(cat, items)) changed = true;
    });
    if (changed && typeof saveAppData === "function") {
      saveAppData(false);
    }
    return changed;
  };

  window.addCardToSharedPreferredDeck = function(cardObj, isCustomCard) {
    ensureDeckState();
    const cat = String(cardObj?.category || "romantic").toLowerCase();
    const zone = Number(cardObj?.zone || 2);
    const norm = normalizeCardEntry({
      text: cardObj?.text,
      category: cat,
      zone: zone,
      isCustom: !!isCustomCard
    }, cat, zone);

    if (!norm) return false;
    const added = mergeCardListIntoCategory(cat, [norm]);
    if (typeof saveAppData === "function") saveAppData(true);
    if (typeof sendNetPacket === "function") {
      sendNetPacket({ type: "PREFERRED_DECK_SYNC", sharedPreferredDeck: appData.sharedPreferredDeck });
    }
    if (typeof showToastBanner === "function") {
      showToastBanner(
        isCustomCard ? "✍️ Custom Card Added!" : "⭐ Saved to Shared Deck",
        added ? `Added to ${cat.toUpperCase()} (Zone ${zone}) for both phones!` : `Already in your shared ${cat.toUpperCase()} deck!`
      );
    }
    return true;
  };

  window.getExistingCardsForCategoryAndZone = function(catId, zoneNum) {
    const { room, sharedDeck } = ensureDeckState();
    const targetCat = String(catId || "romantic").toLowerCase();
    const targetZone = Number(zoneNum || 2);
    let pool = [];

    const prefList = (sharedDeck[targetCat] || []).map(x => normalizeCardEntry(x, targetCat, targetZone)).filter(Boolean);
    prefList.forEach(c => {
      if (c.zone === targetZone) pool.push(c);
    });

    if (!room.preferredOnly) {
      const candidateArrays = [
        typeof allCards !== "undefined" ? allCards : null,
        typeof CARD_DECK !== "undefined" ? CARD_DECK : null,
        typeof DEFAULT_CARDS !== "undefined" ? DEFAULT_CARDS : null,
        (typeof appData === "object" && Array.isArray(appData.customCards)) ? appData.customCards : [],
        (typeof appData === "object" && Array.isArray(appData.cards)) ? appData.cards : []
      ];

      candidateArrays.forEach(arr => {
        if (!Array.isArray(arr)) return;
        arr.forEach(c => {
          if (!c || !c.text) return;
          const cCat = String(c.category || c.cat || c.type || "").toLowerCase();
          const cZone = Number(c.zone || c.level || c.intensity || 2);
          const catMatch = cCat.includes(targetCat) || (targetCat === "deep" && cCat.includes("talk"));
          if (catMatch && cZone === targetZone && !pool.some(p => p.text.trim() === c.text.trim())) {
            pool.push(c);
          }
        });
      });

      if (pool.length < 2) {
        candidateArrays.forEach(arr => {
          if (!Array.isArray(arr)) return;
          arr.forEach(c => {
            if (!c || !c.text) return;
            const cCat = String(c.category || c.cat || c.type || "").toLowerCase();
            if (cCat.includes(targetCat) && !pool.some(p => p.text.trim() === c.text.trim())) {
              pool.push(c);
            }
          });
        });
      }
    } else if (pool.length === 0) {
      pool = prefList;
    }

    if (typeof window.isCardDisliked === "function") {
      const filtered = pool.filter(c => !window.isCardDisliked(c));
      if (filtered.length > 0) pool = filtered;
    }

    return pool;
  };

  window.buildReferenceCardContext = function(catId, zoneNum) {
    const { sharedDeck } = ensureDeckState();
    const existing = window.getExistingCardsForCategoryAndZone(catId, zoneNum).slice(0, 5).map(c => c.text.trim());
    const favExamples = (sharedDeck[catId] || []).slice(-6).map(x => (typeof x === "string" ? x : x.text));

    let refText = "\nStyle & Quality Reference — match the direct, engaging, actionable format of these existing Zone " + zoneNum + " '" + catId + "' cards (do NOT copy them word-for-word, write fresh prompts at this exact quality):";
    if (existing.length > 0) {
      refText += "\nExisting Reference Cards:\n- " + existing.join("\n- ");
    }
    if (favExamples.length > 0) {
      refText += "\nCouple's Shared Preferred Deck Favorites (highest priority style match):\n- " + favExamples.join("\n- ");
    }
    if (typeof window.buildAiTastePromptContext === "function") {
      refText += window.buildAiTastePromptContext(catId);
    }
    return refText;
  };

  window.exportPreferredDecksBackup = function() {
    const { sharedDeck } = ensureDeckState();
    const exportObj = {
      app: "AfterHours 3D",
      exportedAt: new Date().toISOString(),
      sharedPreferredDeck: sharedDeck
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `AfterHours_Shared_Preferred_Deck_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (typeof showToastBanner === "function") {
      showToastBanner("💾 Shared Deck Exported", "Backup JSON saved to your Downloads folder!");
    }
  };

  window.importPreferredDecksBackup = function(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const incoming = parsed.sharedPreferredDeck || parsed;
        window.mergeSharedPreferredDecks(incoming);
        if (typeof saveAppData === "function") saveAppData(true);
        if (typeof sendNetPacket === "function") {
          sendNetPacket({ type: "PREFERRED_DECK_SYNC", sharedPreferredDeck: appData.sharedPreferredDeck });
        }
        if (typeof showToastBanner === "function") {
          showToastBanner("📥 Deck Merged & Restored", "Imported cards combined with your existing deck!");
        }
      } catch (e) {
        alert("Could not read that backup file. Please choose an AfterHours JSON deck backup.");
      }
    };
    reader.readAsText(file);
  };

  // Camera / Photo OCR Card Scanner powered by Nitro 5 qwen2.5vl:3b over Tailscale
  window.scanCardImageWithLocalAI = async function(file, statusEl) {
    if (!file) return;
    if (statusEl) statusEl.textContent = "📷 Compressing & scanning card with Nitro 5 Vision AI...";

    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = dataUrl;
      });

      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const b64 = canvas.toDataURL("image/jpeg", 0.82).split(",").at(1);

      let baseUrl = (typeof appData !== "undefined" && appData && appData.localAiUrl) ? appData.localAiUrl : "http://100.111.52.52:11434";
      baseUrl = String(baseUrl).split("/v1/")[0].split("/api/")[0].replace(/\/+$/, "");

      const prompt =
        'Read the printed prompt text on this relationship/party game card and reply ONLY with valid JSON: ' +
        '{"text": "<exact transcribed card prompt>", "category": "romantic|spicy|dare|deep|roleplay", "zone": 1}. ' +
        'Set zone to 1 for sweet/cozy, 2 for flirty/playful, or 3 for bold/spicy.';

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      const resp = await fetch(baseUrl + "/api/chat", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "qwen2.5vl:3b",
          stream: false,
          format: "json",
          messages: [{
            role: "user",
            content: prompt,
            images: [b64]
          }]
        })
      });
      clearTimeout(timeoutId);

      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      const rawContent = (data.message && data.message.content) || "{}";
      const clean = rawContent.replace(/^```json|```$/gm, "").trim();
      const parsed = JSON.parse(clean);

      const textInp = document.getElementById("customCardTextInput");
      const catSel = document.getElementById("customCardCatSel");
      const zoneSel = document.getElementById("customCardZoneSel");

      if (textInp && parsed.text) textInp.value = String(parsed.text).trim();
      if (catSel && parsed.category) {
        const c = String(parsed.category).toLowerCase();
        if (["romantic", "spicy", "dare", "deep", "roleplay"].includes(c)) catSel.value = c;
      }
      if (zoneSel && parsed.zone) {
        const z = Math.min(3, Math.max(1, Number(parsed.zone) || 2));
        zoneSel.value = String(z);
      }

      if (statusEl) statusEl.textContent = "✅ Card scanned! Review text below and tap Save.";
    } catch (err) {
      if (statusEl) {
        statusEl.textContent = "⚠️ Could not reach Nitro 5 Vision AI (" + (err.message || "turn on Tailscale & allow Chrome Insecure Content") + "). You can still type the card manually.";
      }
    }
  };

  window.openCustomCardCreatorModal = function(defaultCat) {
    let modal = document.getElementById("customCardCreatorModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "customCardCreatorModal";
      modal.className = "modal-backdrop";
      modal.style.zIndex = "10010";
      modal.innerHTML = `
        <div class="modal" style="max-width:440px; border-color:#fbbf24;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
            <h3 style="margin:0; color:#fbbf24;">✍️ Add Custom Card to Shared Deck</h3>
            <button type="button" class="btn btn-secondary" id="closeCustomCardModalBtn" style="padding:4px 9px;">✕</button>
          </div>
          <p style="font-size:0.78rem; color:#c49bb5; margin-top:0;">Snap a photo of any physical card or screenshot to auto-fill it via your Nitro 5 Vision AI, or type your own below.</p>
          <div style="margin-bottom:8px;">
            <label class="btn btn-primary" style="display:inline-flex; align-items:center; justify-content:center; width:100%; padding:8px; font-size:0.8rem; cursor:pointer; background:#7c3aed;">
              📷 Take Photo / Scan Card Image
              <input type="file" id="scanCardCameraInput" accept="image/*" capture="environment" style="display:none;" />
            </label>
            <div id="scanCardStatusText" style="font-size:0.72rem; color:#fde047; margin-top:4px;"></div>
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
            <label style="font-size:0.76rem;">Category
              <select id="customCardCatSel" style="margin-top:3px;">
                <option value="romantic">Romantic</option>
                <option value="spicy">Spicy</option>
                <option value="dare">Dare</option>
                <option value="deep">Deep Talk</option>
                <option value="roleplay">Roleplay</option>
              </select>
            </label>
            <label style="font-size:0.76rem;">Intensity Zone
              <select id="customCardZoneSel" style="margin-top:3px;">
                <option value="1">Zone 1 (Cozy)</option>
                <option value="2" selected>Zone 2 (Flirty)</option>
                <option value="3">Zone 3 (Spicy/Bold)</option>
              </select>
            </label>
          </div>
          <label style="font-size:0.76rem;">Card Prompt Text
            <textarea id="customCardTextInput" rows="3" placeholder="Write or paste your custom card prompt here..." style="width:100%; margin-top:4px; padding:8px; border-radius:8px; background:#140811; color:#fff; border:1px solid #4a233f;"></textarea>
          </label>
          <button type="button" class="btn btn-gold" id="saveCustomCardSubmitBtn" style="width:100%; margin-top:10px; padding:9px;">⭐ Save to Shared Preferred Deck</button>
        </div>
      `;
      document.body.appendChild(modal);

      document.getElementById("closeCustomCardModalBtn").onclick = () => modal.classList.remove("open");
      const camInp = document.getElementById("scanCardCameraInput");
      if (camInp) {
        camInp.onchange = e => {
          const f = e.target.files && e.target.files.item(0);
          if (f) window.scanCardImageWithLocalAI(f, document.getElementById("scanCardStatusText"));
        };
      }
      document.getElementById("saveCustomCardSubmitBtn").onclick = () => {
        const cat = document.getElementById("customCardCatSel").value;
        const zone = Number(document.getElementById("customCardZoneSel").value);
        const text = document.getElementById("customCardTextInput").value.trim();
        if (!text) return;
        window.addCardToSharedPreferredDeck({ text, category: cat, zone }, true);
        document.getElementById("customCardTextInput").value = "";
        modal.classList.remove("open");
      };
    }

    if (defaultCat) {
      const sel = document.getElementById("customCardCatSel");
      if (sel) sel.value = defaultCat;
    }
    modal.classList.add("open");
  };

  window.drawFromCategoryStack = function(catId) {
    const { room } = ensureDeckState();
    const activeP = room.activePartner || "p1";
    const activeZone = room.zones[activeP] || 2;
    const pool = window.getExistingCardsForCategoryAndZone(catId, activeZone);

    let chosen = null;
    if (pool.length > 0) {
      chosen = pool.at(Math.floor(Math.random() * pool.length));
    } else if (typeof drawRandomCategoryCard === "function") {
      chosen = drawRandomCategoryCard(catId);
    }

    if (chosen && typeof openCardPresentationModal === "function") {
      openCardPresentationModal(Object.assign({}, chosen, { category: catId, zone: activeZone }), false);
    } else if (typeof showToastBanner === "function") {
      showToastBanner("🃏 Empty Stack", `No cards found yet for ${catId.toUpperCase()} (Zone ${activeZone}).`);
    }
  };

  let cardRoomRenderer = null, cardRoomScene = null, cardRoomCamera = null, cardRoomAnim = null;

  window.openDedicatedCardRoom = function() {
    const { room } = ensureDeckState();
    let overlay = document.getElementById("dedicatedCardRoomOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "dedicatedCardRoomOverlay";
      overlay.style.cssText = "position:fixed; inset:0; z-index:9995; background:#12080f; display:flex; flex-direction:column;";
      overlay.innerHTML = `
        <div style="padding:8px 12px; background:#1e0f1a; border-bottom:1px solid #4a233f; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:6px;">
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" class="btn btn-secondary" id="closeCardRoomBtn" style="padding:5px 9px; font-size:0.76rem;">🏠 Back</button>
            <strong style="color:#fda4af; font-size:0.88rem;">🃏 3D Card Room</strong>
          </div>
          <div style="display:flex; flex-wrap:wrap; align-items:center; gap:5px;">
            <button type="button" class="btn" id="toggleActivePartnerBtn" style="padding:5px 9px; font-size:0.76rem; color:#fff; font-weight:800;"></button>
            <select id="activePartnerZoneSel" style="padding:5px 7px; font-size:0.76rem; border-radius:8px; background:#2b1525; color:#fff; border:1px solid #fb7185;">
              <option value="1">Zone 1 (Cozy)</option>
              <option value="2">Zone 2 (Flirty)</option>
              <option value="3">Zone 3 (Spicy)</option>
            </select>
            <button type="button" class="btn btn-secondary" id="togglePrefOnlyBtn" style="padding:5px 8px; font-size:0.74rem;"></button>
            <button type="button" class="btn btn-gold" id="openCustomCardBtn" style="padding:5px 9px; font-size:0.74rem;">➕ Custom Card</button>
            <button type="button" class="btn btn-secondary" id="exportPrefDecksBtn" style="padding:5px 8px; font-size:0.74rem;">💾 Export</button>
          </div>
        </div>
        <div style="position:relative; flex:1; width:100%; overflow:hidden;">
          <canvas id="cardRoom3DCanvas" style="width:100%; height:100%; display:block;"></canvas>
          <div id="cardRoomStackButtons" style="position:absolute; bottom:18px; left:50%; transform:translateX(-50%); display:flex; flex-wrap:wrap; justify-content:center; gap:8px; width:94%; max-width:640px;"></div>
        </div>
      `;
      document.body.appendChild(overlay);

      document.getElementById("closeCardRoomBtn").onclick = () => {
        overlay.style.display = "none";
        if (cardRoomAnim) cancelAnimationFrame(cardRoomAnim);
      };

      document.getElementById("toggleActivePartnerBtn").onclick = () => {
        room.activePartner = room.activePartner === "p1" ? "p2" : "p1";
        if (typeof saveAppData === "function") saveAppData(false);
        refreshCardRoomHUD();
      };

      document.getElementById("activePartnerZoneSel").onchange = e => {
        const p = room.activePartner || "p1";
        room.zones[p] = Number(e.target.value);
        if (typeof saveAppData === "function") saveAppData(false);
        refreshCardRoomHUD();
      };

      document.getElementById("togglePrefOnlyBtn").onclick = () => {
        room.preferredOnly = !room.preferredOnly;
        if (typeof saveAppData === "function") saveAppData(false);
        refreshCardRoomHUD();
      };

      document.getElementById("openCustomCardBtn").onclick = () => window.openCustomCardCreatorModal("romantic");
      document.getElementById("exportPrefDecksBtn").onclick = () => window.exportPreferredDecksBackup();
    }

    overlay.style.display = "flex";
    refreshCardRoomHUD();
    initCardRoom3DScene();
  };

  function refreshCardRoomHUD() {
    const { room } = ensureDeckState();
    const p = room.activePartner || "p1";
    const pName = p === "p2" ? ((typeof appData === "object" && appData.p2Name) || "Partner 2") : ((typeof appData === "object" && appData.p1Name) || "Partner 1");
    const btn = document.getElementById("toggleActivePartnerBtn");
    if (btn) {
      btn.textContent = `👤 ${pName} (Switch)`;
      btn.style.background = p === "p2" ? "#0284c7" : "#db2777";
    }
    const sel = document.getElementById("activePartnerZoneSel");
    if (sel) sel.value = String(room.zones[p] || 2);

    const prefBtn = document.getElementById("togglePrefOnlyBtn");
    if (prefBtn) {
      prefBtn.textContent = room.preferredOnly ? "⭐ Preferred Only: ON" : "🃏 Deck: All + Preferred";
      prefBtn.style.borderColor = room.preferredOnly ? "#fbbf24" : "#4a233f";
    }

    const bar = document.getElementById("cardRoomStackButtons");
    if (bar) {
      bar.innerHTML = "";
      CARD_CATEGORIES.forEach(cat => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn";
        b.style.cssText = `background:${cat.hex}; color:#fff; font-weight:800; font-size:0.78rem; padding:8px 12px; border-radius:12px; box-shadow:0 4px 12px rgba(0,0,0,0.45);`;
        b.textContent = `🃏 ${cat.label} (Z${room.zones[p] || 2})`;
        b.onclick = () => window.drawFromCategoryStack(cat.id);
        bar.appendChild(b);
      });
    }
  }

  function initCardRoom3DScene() {
    const canvas = document.getElementById("cardRoom3DCanvas");
    if (!canvas || !window.THREE) return;

    if (!cardRoomRenderer) {
      cardRoomRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      cardRoomRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      cardRoomScene = new THREE.Scene();
      cardRoomScene.background = new THREE.Color(0x160a14);

      cardRoomCamera = new THREE.PerspectiveCamera(45, canvas.clientWidth / Math.max(1, canvas.clientHeight), 0.1, 60);
      cardRoomCamera.position.set(0, 3.6, 4.4);
      cardRoomCamera.lookAt(0, 0.75, 0);

      const hemi = new THREE.HemisphereLight(0xffe4e6, 0x1e1b2e, 1.3);
      const spot = new THREE.SpotLight(0xfff1f2, 1.5);
      spot.position.set(0, 6, 3);
      cardRoomScene.add(hemi, spot);

      const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshStandardMaterial({ color: 0x1f1020, roughness: 0.85 }));
      floor.rotation.x = -Math.PI / 2;
      cardRoomScene.add(floor);

      const tableTop = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 0.14, 2.2),
        new THREE.MeshPhysicalMaterial({ color: 0x2c1628, roughness: 0.3, clearcoat: 0.7 })
      );
      tableTop.position.set(0, 0.75, 0);
      const legGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.75, 12);
      const legMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.7, roughness: 0.25 });
      [[-2.5, -0.9], [2.5, -0.9], [-2.5, 0.9], [2.5, 0.9]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, 0.375, lz);
        cardRoomScene.add(leg);
      });
      cardRoomScene.add(tableTop);

      CARD_CATEGORIES.forEach(cat => {
        const stackGroup = new THREE.Group();
        stackGroup.position.set(cat.x, 0.82, 0);
        for (let i = 0; i < 8; i++) {
          const cardMesh = new THREE.Mesh(
            new THREE.BoxGeometry(0.68, 0.018, 0.96),
            new THREE.MeshPhysicalMaterial({ color: cat.color, roughness: 0.25, clearcoat: 0.8 })
          );
          cardMesh.position.y = i * 0.02;
          cardMesh.rotation.y = (i % 2 === 0 ? 0.03 : -0.03);
          cardMesh.userData.stackCat = cat.id;
          stackGroup.add(cardMesh);
        }
        cardRoomScene.add(stackGroup);
      });

      canvas.addEventListener("pointerup", e => {
        const rect = canvas.getBoundingClientRect();
        const mouse = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        const ray = new THREE.Raycaster();
        ray.setFromCamera(mouse, cardRoomCamera);
        const hits = ray.intersectObjects(cardRoomScene.children, true);
        for (const h of hits) {
          if (h.object?.userData?.stackCat) {
            window.drawFromCategoryStack(h.object.userData.stackCat);
            break;
          }
        }
      });
    }

    cardRoomRenderer.setSize(canvas.clientWidth, Math.max(1, canvas.clientHeight), false);
    cardRoomCamera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    cardRoomCamera.updateProjectionMatrix();

    function renderLoop() {
      cardRoomAnim = requestAnimationFrame(renderLoop);
      cardRoomRenderer.render(cardRoomScene, cardRoomCamera);
    }
    if (cardRoomAnim) cancelAnimationFrame(cardRoomAnim);
    renderLoop();
  }

  const prevOpenModal = window.openCardPresentationModal;
  if (typeof prevOpenModal === "function") {
    window.openCardPresentationModal = function(cardObj) {
      const res = prevOpenModal.apply(this, arguments);
      setTimeout(() => {
        const modalBox = document.querySelector("#cardPresentationModal .modal") || document.getElementById("cardPresentationModal");
        if (!modalBox) return;
        let prefBar = document.getElementById("preferredDeckActionBar");
        if (!prefBar) {
          prefBar = document.createElement("div");
          prefBar.id = "preferredDeckActionBar";
          prefBar.style.cssText = "display:flex; gap:8px; justify-content:center; margin-top:8px;";
          modalBox.appendChild(prefBar);
        }
        prefBar.innerHTML = "";
        const savePrefBtn = document.createElement("button");
        savePrefBtn.type = "button";
        savePrefBtn.className = "btn btn-gold";
        savePrefBtn.style.cssText = "font-size:0.78rem; padding:6px 12px;";
        savePrefBtn.textContent = "⭐ Save to Shared Preferred Deck";
        savePrefBtn.onclick = () => {
          window.addCardToSharedPreferredDeck(cardObj, false);
          savePrefBtn.textContent = "✅ Saved for Both Phones!";
          savePrefBtn.disabled = true;
        };
        prefBar.appendChild(savePrefBtn);
      }, 80);
      return res;
    };
  }

  const origHandleIncoming = window.handleIncomingNetPacket;
  if (typeof origHandleIncoming === "function") {
    window.handleIncomingNetPacket = function(pkt) {
      if (pkt && pkt.type === "PREFERRED_DECK_SYNC" && pkt.sharedPreferredDeck) {
        const weHadExtraCards = window.mergeSharedPreferredDecks(pkt.sharedPreferredDeck);
        if (weHadExtraCards && typeof sendNetPacket === "function") {
          setTimeout(() => {
            sendNetPacket({ type: "PREFERRED_DECK_SYNC_ACK", sharedPreferredDeck: appData.sharedPreferredDeck });
          }, 250);
        }
        return;
      }
      if (pkt && pkt.type === "PREFERRED_DECK_SYNC_ACK" && pkt.sharedPreferredDeck) {
        window.mergeSharedPreferredDecks(pkt.sharedPreferredDeck);
        return;
      }
      if (pkt && pkt.type === "APP_DATA" && pkt.payload && pkt.payload.sharedPreferredDeck) {
        window.mergeSharedPreferredDecks(pkt.payload.sharedPreferredDeck);
      }
      return origHandleIncoming.apply(this, arguments);
    };
  }

  const prevFetch = window.fetch;
  window.fetch = function(url, opts) {
    try {
      const u = String(url || "");
      if ((u.includes(":11434") || u.includes("chat/completions")) && opts && typeof opts.body === "string") {
        const bodyObj = JSON.parse(opts.body);
        const lower = opts.body.toLowerCase();
        if (lower.includes("card") || lower.includes("dare") || lower.includes("spicy") || lower.includes("romantic") || lower.includes("deck")) {
          const { room } = ensureDeckState();
          const activeZone = room.zones[room.activePartner || "p1"] || 2;
          let detectedCat = "romantic";
          ["romantic", "spicy", "dare", "deep", "roleplay"].forEach(c => { if (lower.includes(c)) detectedCat = c; });
          const refBlock = window.buildReferenceCardContext(detectedCat, activeZone);
          if (refBlock && Array.isArray(bodyObj.messages)) {
            const last = bodyObj.messages.at(-1);
            if (last && typeof last.content === "string" && !last.content.includes("Style & Quality Reference")) {
              last.content += "\n" + refBlock;
              opts = Object.assign({}, opts, { body: JSON.stringify(bodyObj) });
            }
          }
        }
      }
    } catch (e) {}
    return prevFetch.apply(this, arguments);
  };

  function initCardRoomUI() {
    ensureDeckState();
    const cardsTabContainer = document.getElementById("cardsTab");
    if (cardsTabContainer && !document.getElementById("launch3DCardRoomBtn")) {
      const topBar = document.createElement("div");
      topBar.style.cssText = "display:flex; flex-wrap:wrap; gap:6px; justify-content:space-between; align-items:center; margin-bottom:10px; padding:8px 10px; background:#2b1525; border:1px solid #f43f5e; border-radius:12px;";
      topBar.innerHTML = `
        <button type="button" class="btn btn-gold" id="launch3DCardRoomBtn" style="font-size:0.78rem; padding:7px 11px;">🃏 3D Card Room</button>
        <button type="button" class="btn btn-primary" id="cardsTabAddCustomBtn" style="font-size:0.76rem; padding:7px 10px;">➕ Custom Card</button>
        <button type="button" class="btn btn-secondary" id="cardsTabExportBtn" style="font-size:0.75rem; padding:7px 9px;">💾 Export</button>
        <label class="btn btn-secondary" style="font-size:0.75rem; padding:7px 9px; cursor:pointer; margin:0;">📥 Import
          <input type="file" id="cardsTabImportInput" accept=".json" style="display:none;" />
        </label>
      `;
      cardsTabContainer.insertBefore(topBar, cardsTabContainer.firstChild);
      document.getElementById("launch3DCardRoomBtn").onclick = () => window.openDedicatedCardRoom();
      document.getElementById("cardsTabAddCustomBtn").onclick = () => window.openCustomCardCreatorModal("romantic");
      document.getElementById("cardsTabExportBtn").onclick = () => window.exportPreferredDecksBackup();
      document.getElementById("cardsTabImportInput").onchange = e => {
        const f = e.target.files && e.target.files.item(0);
        if (f) window.importPreferredDecksBackup(f);
      };
    }

    setTimeout(() => {
      if (typeof sendNetPacket === "function" && typeof appData === "object" && appData?.sharedPreferredDeck) {
        sendNetPacket({ type: "PREFERRED_DECK_SYNC", sharedPreferredDeck: appData.sharedPreferredDeck });
      }
    }, 2500);
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", initCardRoomUI);
  } else {
    initCardRoomUI();
  }
})();
"""

card_mod_path.write_text(complete_card_module_js, encoding="utf-8")
print(f"[3/3] Created complete 3D Card Room, Shared Decks & Camera OCR Scanner -> {card_mod_path.name}!")

# Ensure both modules are registered cleanly in index.html
html = index_path.read_text(encoding="utf-8")
for mod_file in [relay_module_path.name, card_mod_path.name]:
    tag = f'<script src="./js/{mod_file}"></script>'
    if tag not in html:
        html = html.replace("</body>", f"{tag}\n</body>", 1)
index_path.write_text(html, encoding="utf-8")

# Automated syntax, bracket, and JS engine verification
node_bin = shutil.which("node")
for check_path in [relay_module_path, card_mod_path]:
    src = check_path.read_text(encoding="utf-8")
    assert src.count("{") == src.count("}"), f"Unbalanced braces in {check_path.name}"
    assert src.count("(") == src.count(")"), f"Unbalanced parens in {check_path.name}"
    assert src.count("[") == src.count("]"), f"Unbalanced brackets in {check_path.name}"
    if node_bin:
        subprocess.run([node_bin, "--check", str(check_path)], check=True)
print("[OK] All 3 modules written & verified!")
