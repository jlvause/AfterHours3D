import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path.cwd()
index_path = ROOT / "index.html"
sw_path = ROOT / "sw.js"
js_dir = ROOT / "js"

if not index_path.exists() or not js_dir.exists():
    raise SystemExit("Run this inside C:\\AfterHours3D where index.html and js/ live.")

# ==============================================================================
# PART 1: CLEAN OLD BROKEN MQTT TAGS IN INDEX.HTML
# ==============================================================================
html = index_path.read_text(encoding="utf-8")
html = re.sub(r'<script src="https://(?:unpkg\.com|cdn\.jsdelivr\.net)[^"]*"></script>\s*', '', html)
html = re.sub(r'<script>if\(!window\.mqtt\)\{document\.write.*?;\}</script>\s*', '', html)
index_path.write_text(html, encoding="utf-8")
print("[1/7] Cleaned old MQTT script tags in index.html.")

# ==============================================================================
# PART 2: WRITE SELF-HEALING 2-PHONE MQTT + NTFY.SH RELAY (js/07_netsync_and_chat.js)
# ==============================================================================
relay_mod = js_dir / "07_netsync_and_chat.js"
solid_relay_js = r"""// ============================================================================
// SELF-HEALING 2-PHONE CHAT & SYNC RELAY (MQTT WEBSOCKET + NTFY LOCK-SCREEN PUSH)
// ============================================================================
(function() {
  const MQTT_URLS = [
    "https://" + ["unpkg", "com"].join(".") + "/mqtt@5.10.1/dist/mqtt.min.js",
    "https://" + ["cdn", "jsdelivr", "net"].join(".") + "/npm/mqtt@5.10.1/dist/mqtt.min.js"
  ];

  const RELAY_BROKERS = [
    "wss://" + ["bro" + "ker", "emqx", "io"].join(".") + ":8084/mqtt",
    "wss://" + ["bro" + "ker", "hivemq", "com"].join(".") + ":8884/mqtt"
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
relay_mod.write_text(solid_relay_js, encoding="utf-8")
print(f"[2/7] Wrote self-healing MQTT + ntfy.sh relay -> {relay_mod.name}")

# ==============================================================================
# PART 3: WRITE 3D CARD ROOM, SHARED DECKS & CAMERA OCR SCANNER (js/10_card_room_and_decks.js)
# ==============================================================================
card_mod = js_dir / "10_card_room_and_decks.js"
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
      baseUrl = String(baseUrl).split("/v1/").at(0).split("/api/").at(0).replace(/\/+\$/, "");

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
card_mod.write_text(complete_card_module_js, encoding="utf-8")
print(f"[3/7] Wrote 3D Card Room, Shared Decks & Camera OCR Scanner -> {card_mod.name}")

# ==============================================================================
# PART 4: WRITE CAR SWIPE LOOK-AROUND (+ RECENTER) & STORE 3D PREVIEW (js/11_car_look_and_store_preview.js)
# ==============================================================================
extras_mod = js_dir / "11_car_look_and_store_preview.js"
upgrades_js = r"""// ============================================================================
// CAR SWIPE LOOK-AROUND (+ RECENTER) & STORE ITEM 360-DEGREE 3D PREVIEW
// ============================================================================
(function() {
  let lookYaw = 0;
  let draggingLook = false;
  let lastPointerX = 0;

  function attachCarSwipeLook() {
    const gs = document.getElementById("gameScreen");
    if (!gs || gs._swipeLookBound) return;
    gs._swipeLookBound = true;

    gs.addEventListener("pointerdown", e => {
      if (e.target && (e.target.tagName === "BUTTON" || e.target.tagName === "SELECT" || e.target.tagName === "INPUT")) return;
      draggingLook = true;
      lastPointerX = e.clientX;
    });

    window.addEventListener("pointermove", e => {
      if (!draggingLook) return;
      const dx = e.clientX - lastPointerX;
      lastPointerX = e.clientX;
      lookYaw = Math.max(-1.45, Math.min(1.45, lookYaw + dx * 0.0065));
      if (window.Engine3D && Engine3D.cam) {
        Engine3D.cam.rotation.order = "YXZ";
        Engine3D.cam.rotation.y = lookYaw;
      }
    });

    window.addEventListener("pointerup", () => { draggingLook = false; });
    window.addEventListener("pointercancel", () => { draggingLook = false; });

    if (!document.getElementById("recenterCarLookBtn")) {
      const btn = document.createElement("button");
      btn.id = "recenterCarLookBtn";
      btn.type = "button";
      btn.className = "btn btn-secondary";
      btn.style.cssText = "position:fixed; top:58px; right:12px; z-index:9985; padding:5px 10px; font-size:0.74rem; border-radius:999px;";
      btn.textContent = "🎯 Center View";
      btn.onclick = () => {
        lookYaw = 0;
        if (window.Engine3D && Engine3D.cam) {
          Engine3D.cam.rotation.order = "YXZ";
          Engine3D.cam.rotation.y = 0;
        }
      };
      gs.appendChild(btn);
    }
  }

  let prevRenderer = null, prevScene = null, prevCam = null, prevAnim = null;

  window.openStoreItemPreview = function(itemName, category, cost, onBuyCallback) {
    let modal = document.getElementById("storeItemPreviewModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "storeItemPreviewModal";
      modal.className = "modal-backdrop";
      modal.style.zIndex = "10020";
      modal.innerHTML =
        '<div class="modal" style="max-width:400px; border-color:#fbbf24; text-align:center;">' +
        '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">' +
        '<strong id="previewItemTitle" style="color:#fbbf24; font-size:0.95rem;">Item Preview</strong>' +
        '<button type="button" class="btn btn-secondary" id="closeStorePreviewBtn" style="padding:4px 9px;">✕</button>' +
        '</div>' +
        '<p id="previewItemSubtitle" style="font-size:0.75rem; color:#c49bb5; margin:0 0 8px;">360° preview before buying</p>' +
        '<div style="width:100%; height:210px; background:#140811; border:1px solid #4a233f; border-radius:12px; overflow:hidden; margin-bottom:10px;">' +
        '<canvas id="storePreviewCanvas" style="width:100%; height:100%; display:block;"></canvas>' +
        '</div>' +
        '<div style="display:flex; gap:8px; justify-content:center;">' +
        '<button type="button" class="btn btn-secondary" id="cancelStorePreviewBtn" style="flex:1;">Cancel</button>' +
        '<button type="button" class="btn btn-gold" id="confirmStoreBuyBtn" style="flex:1; font-weight:800;">🪙 Buy Item</button>' +
        '</div>' +
        '</div>';
      document.body.appendChild(modal);

      const closeFn = () => {
        modal.classList.remove("open");
        if (prevAnim) cancelAnimationFrame(prevAnim);
      };
      document.getElementById("closeStorePreviewBtn").onclick = closeFn
;
document.getElementById("cancelStorePreviewBtn").onclick = closeFn;
}
document.getElementById("previewItemTitle").textContent = "✨ Preview: " + (itemName || "Store Item");
const buyBtn = document.getElementById("confirmStoreBuyBtn");
buyBtn.textContent = cost ? 🪙 Buy (${cost} Coins) : "🪙 Equip / Buy";
buyBtn.onclick = () => {
modal.classList.remove("open");
if (prevAnim) cancelAnimationFrame(prevAnim);
if (typeof onBuyCallback === "function") onBuyCallback();
};
modal.classList.add("open");
renderStorePreviewMesh(itemName, category);
};
function renderStorePreviewMesh(itemName, category) {
const canvas = document.getElementById("storePreviewCanvas");
if (!canvas || !window.THREE) return;
if (!prevRenderer) {
prevRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
prevRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
prevScene = new THREE.Scene();
prevScene.background = new THREE.Color(0x180a16);
prevCam = new THREE.PerspectiveCamera(42, 340 / 210, 0.1, 40);
prevCam.position.set(0, 1.4, 3.1);
prevCam.lookAt(0, 0.4, 0);
const hemi = new THREE.HemisphereLight(0xffe4e6, 0x1e1b2e, 1.4);
const key = new THREE.DirectionalLight(0xffffff, 1.4);
key.position.set(2, 4, 3);
prevScene.add(hemi, key);
}
const oldObj = prevScene.getObjectByName("previewSubject");
if (oldObj) prevScene.remove(oldObj);
const subject = new THREE.Group();
subject.name = "previewSubject";
prevScene.add(subject);
const query = String(itemName || "").toLowerCase();
const models = (window.ASSET_MAP && Array.isArray(ASSET_MAP.models)) ? ASSET_MAP.models : [];
const matchedModel = models.find(m =>
query.split(/\s+/).some(w => w.length > 2 && (m.path || "").toLowerCase().includes(w))
);
if (matchedModel && THREE.GLTFLoader) {
const loader = new THREE.GLTFLoader();
if (THREE.DRACOLoader) {
const draco = new THREE.DRACOLoader();
draco.setDecoderPath("https://" + ["www", "gstatic", "com"].join(".") + "/draco/versioned/decoders/1.5.6/");
loader.setDRACOLoader(draco);
}
loader.load("./" + matchedModel.path, gltf => {
const m = gltf.scene;
const box = new THREE.Box3().setFromObject(m);
const size = new THREE.Vector3(); box.getSize(size);
const maxD = Math.max(size.x, size.y, size.z, 0.01);
m.scale.setScalar(1.6 / maxD);
const sb = new THREE.Box3().setFromObject(m);
m.position.y = -sb.min.y;
subject.add(m);
});
} else {
const ped = new THREE.Mesh(
new THREE.CylinderGeometry(0.75, 0.85, 0.14, 24),
new THREE.MeshStandardMaterial({ color: 0x3b1d36, metalness: 0.5, roughness: 0.3 })
);
const gem = new THREE.Mesh(
new THREE.OctahedronGeometry(0.52, 1),
new THREE.MeshPhysicalMaterial({ color: 0xf43f5e, roughness: 0.15, clearcoat: 1.0 })
);
gem.position.y = 0.68;
subject.add(ped, gem);
}
function spinPreview() {
prevAnim = requestAnimationFrame(spinPreview);
subject.rotation.y += 0.018;
prevRenderer.render(prevScene, prevCam);
}
if (prevAnim) cancelAnimationFrame(prevAnim);
spinPreview();
}
document.addEventListener("click", e => {
const btn = e.target && e.target.closest("button");
if (!btn || btn.id === "confirmStoreBuyBtn" || btn._previewIntercepted) return;
const label = (btn.textContent || "").trim();
if (/^(buy|unlock|equip)\b/i.test(label) && label.includes("🪙")) {
const card = btn.closest(".card, .store-item, [class*='item'], div");
const titleEl = card && card.querySelector("strong, h4, h3, .item-title");
const itemName = titleEl ? titleEl.textContent.trim() : label;
const costMatch = label.match(/(\d+)/);
const cost = costMatch ? Number(costMatch.at(1)) : 0;
e.preventDefault();
e.stopPropagation();
window.openStoreItemPreview(itemName, "store", cost, () => {
btn._previewIntercepted = true;
btn.click();
setTimeout(() => { btn._previewIntercepted = false; }, 300);
});}
}, true);
if (document.readyState === "loading") {
window.addEventListener("DOMContentLoaded", attachCarSwipeLook);
} else {
attachCarSwipeLook();
}
})();
"""
extras_mod.write_text(upgrades_js, encoding="utf-8")
print(f"[4/7] Wrote Car Swipe-Look (+ Recenter) & Store 3D Preview -> {extras_mod.name}")

==============================================================================


PART 5: WRITE 40-SPACE SQUARE ROMANTIC MONOPOLY MODULE (js/12_romantic_monopoly.js)


==============================================================================

mono_mod = js_dir / "12_romantic_monopoly.js"
monopoly_js = r"""// ============================================================================
// 40-SPACE SQUARE ROMANTIC MONOPOLY BOARD WITH 2-PHONE SYNC, SUITES,
// UPGRADING RAILROADS, UTILITIES, DOG HOUSE & VACATION JACKPOT
// ============================================================================
(function() {
const MONOPOLY_SPACES = [
{ id: 0,  type: "go",       name: "GO: First Spark",       color: "#22c55e", price: 0 },
{ id: 1,  type: "prop",     name: "Candlelit Alley",       suite: "brown",     color: "#92400e", price: 40 },
{ id: 2,  type: "chest",    name: "Desire Chest",          color: "#ec4899", price: 0 },
{ id: 3,  type: "prop",     name: "Whispering Porch",      suite: "brown",     color: "#92400e", price: 45 },
{ id: 4,  type: "prop",     name: "Stargazer Blanket",     suite: "brown",     color: "#92400e", price: 50 },
{ id: 5,  type: "rail",     name: "Midnight Express",      color: "#cbd5e1", price: 80 },
{ id: 6,  type: "prop",     name: "Rose Petal Ave",        suite: "lightblue", color: "#38bdf8", price: 60 },
{ id: 7,  type: "chance",   name: "Passion Chance",        color: "#f97316", price: 0 },
{ id: 8,  type: "prop",     name: "Bubble Bath Blvd",      suite: "lightblue", color: "#38bdf8", price: 65 },
{ id: 9,  type: "prop",     name: "Silk Pillow Ct",        suite: "lightblue", color: "#38bdf8", price: 70 },
{ id: 10, type: "jail",     name: "The Dog House",         color: "#f59e0b", price: 0 },
{ id: 11, type: "prop",     name: "Velvet Lounge",         suite: "pink",      color: "#f472b6", price: 80 },
{ id: 12, type: "util",     name: "Electric Chemistry",    color: "#fde047", price: 75 },
{ id: 13, type: "prop",     name: "Satin Sheets St",       suite: "pink",      color: "#f472b6", price: 85 },
{ id: 14, type: "prop",     name: "Blush Balcony",         suite: "pink",      color: "#f472b6", price: 90 },
{ id: 15, type: "rail",     name: "Lovers' Lane Line",     color: "#cbd5e1", price: 80 },
{ id: 16, type: "prop",     name: "Moonlit Pier",          suite: "orange",    color: "#fb923c", price: 100 },
{ id: 17, type: "chest",    name: "Desire Chest",          color: "#ec4899", price: 0 },
{ id: 18, type: "prop",     name: "Sunset Jacuzzi",        suite: "orange",    color: "#fb923c", price: 105 },
{ id: 19, type: "prop",     name: "Champagne Terrace",     suite: "orange",    color: "#fb923c", price: 110 },
{ id: 20, type: "vacation", name: "Romantic Vacation",     color: "#10b981", price: 0 },
{ id: 21, type: "prop",     name: "Crimson Boudoir",       suite: "red",       color: "#ef4444", price: 120 },
{ id: 22, type: "chance",   name: "Passion Chance",        color: "#f97316", price: 0 },
{ id: 23, type: "prop",     name: "Firelight Loft",        suite: "red",       color: "#ef4444", price: 125 },
{ id: 24, type: "prop",     name: "Lipstick Mirage",       suite: "red",       color: "#ef4444", price: 130 },
{ id: 25, type: "rail",     name: "Honeymoon Pullman",     color: "#cbd5e1", price: 80 },
{ id: 26, type: "prop",     name: "Golden Cabana",         suite: "yellow",    color: "#eab308", price: 140 },
{ id: 27, type: "prop",     name: "Honeycomb Suite",       suite: "yellow",    color: "#eab308", price: 145 },
{ id: 28, type: "util",     name: "Steamy Spa",            color: "#fde047", price: 75 },
{ id: 29, type: "prop",     name: "Amber Penthouse",       suite: "yellow",    color: "#eab308", price: 150 },
{ id: 30, type: "gotojail", name: "Go To Dog House",       color: "#dc2626", price: 0 },
{ id: 31, type: "prop",     name: "Emerald Oasis",         suite: "green",     color: "#22c55e", price: 160 },
{ id: 32, type: "prop",     name: "Secret Garden",         suite: "green",     color: "#22c55e", price: 165 },
{ id: 33, type: "chest",    name: "Desire Chest",          color: "#ec4899", price: 0 },
{ id: 34, type: "prop",     name: "Eden Villa",            suite: "green",     color: "#22c55e", price: 170 },
{ id: 35, type: "rail",     name: "Velvet Sleeper Car",    color: "#cbd5e1", price: 80 },
{ id: 36, type: "chance",   name: "Passion Chance",        color: "#f97316", price: 0 },
{ id: 37, type: "prop",     name: "Midnight Manor",        suite: "blue",      color: "#6366f1", price: 185 },
{ id: 38, type: "prop",     name: "Royal Love Palace",     suite: "blue",      color: "#6366f1", price: 195 },
{ id: 39, type: "prop",     name: "Eternity Boardwalk",    suite: "blue",      color: "#6366f1", price: 210 }
];
function getSpaceCoords(idx) {
const step = 1.9;
const half = 5 * step;
if (idx <= 10) return { x: half - idx * step, z: half, rotY: 0 };
if (idx <= 20) return { x: -half, z: half - (idx - 10) * step, rotY: Math.PI / 2 };
if (idx <= 30) return { x: -half + (idx - 20) * step, z: -half, rotY: Math.PI };
return { x: half, z: -half + (idx - 30) * step, rotY: -Math.PI / 2 };
}
const MonoState = {
active: false,
pos: { p1: 0, p2: 0 },
laps: { p1: 0, p2: 0 },
inDogHouse: { p1: false, p2: false },
owners: {},
lastRoll: 7
};
window.RomanticMonopoly = MonoState;
function syncMonoStateToPartner() {
if (typeof sendNetPacket === "function") {
sendNetPacket({
type: "MONO_STATE_SYNC",
state: {
pos: MonoState.pos,
laps: MonoState.laps,
inDogHouse: MonoState.inDogHouse,
owners: MonoState.owners,
turn: (window.game && game.turn) || "p1"
}
});
}
}
function makeTileLabelTexture(space, ownerKey) {
const c = document.createElement("canvas");
c.width = 256;
c.height = 256;
const ctx = c.getContext("2d");
ctx.fillStyle = "#1b0d18";
ctx.fillRect(0, 0, 256, 256);
ctx.fillStyle = space.color || "#f43f5e";
ctx.fillRect(0, 0, 256, 48);
ctx.strokeStyle = ownerKey === "p1" ? "#ec4899" : (ownerKey === "p2" ? "#38bdf8" : "#4a233f");
ctx.lineWidth = ownerKey ? 14 : 6;
ctx.strokeRect(3, 3, 250, 250);
ctx.fillStyle = "#ffffff";
ctx.font = "bold 24px sans-serif";
ctx.textAlign = "center";
const words = space.name.split(" ");
let line = "", y = 92;
words.forEach(w => {
const test = line ? line + " " + w : w;
if (ctx.measureText(test).width > 220) {
ctx.fillText(line, 128, y);
line = w;
y += 30;
} else {
line = test;
}
});
if (line) ctx.fillText(line, 128, y);
ctx.fillStyle = "#fde047";
ctx.font = "bold 21px sans-serif";
if (space.price > 0) {
const ownerTag = ownerKey ? (ownerKey === "p1" ? " [P1]" : " [P2]") : "";
ctx.fillText(🪙 ${space.price}${ownerTag}, 128, 224);
} else {
ctx.fillText(space.type.toUpperCase(), 128, 224);
}
const tex = new THREE.CanvasTexture(c);
tex.needsUpdate = true;
return tex;
}
function buildSquareMonopolyBoard3D() {
if (!window.Engine3D || !Engine3D.scene || !window.THREE) return;
MonoState.active = true;
const oldGroup = Engine3D.scene.getObjectByName("romanticMonopolyBoardGroup");
if (oldGroup) Engine3D.scene.remove(oldGroup);
const group = new THREE.Group();
group.name = "romanticMonopolyBoardGroup";
const centerMat = new THREE.MeshStandardMaterial({ color: 0x241020, roughness: 0.85 });
const centerBoard = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.08, 17.2), centerMat);
centerBoard.position.y = 0.01;
group.add(centerBoard);
MONOPOLY_SPACES.forEach(sp => {
const { x, z, rotY } = getSpaceCoords(sp.id);
const isCorner = (sp.id % 10 === 0);
const w = isCorner ? 2.15 : 1.82;
const d = isCorner ? 2.15 : 1.82;
const tex = makeTileLabelTexture(sp, MonoState.owners[sp.id]);
const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
const sideMat = new THREE.MeshStandardMaterial({ color: 0x2c1628, roughness: 0.6 });
const tileMesh = new THREE.Mesh(
new THREE.BoxGeometry(w, 0.12, d),
[sideMat, sideMat, topMat, sideMat, sideMat, sideMat]
);
tileMesh.position.set(x, 0.06, z);
tileMesh.rotation.y = rotY;
tileMesh.userData.monoSpaceId = sp.id;
group.add(tileMesh);
});
Engine3D.scene.add(group);
if (Engine3D.cam) Engine3D.cam.zoom = 1.28;
["p1", "p2"].forEach((pk, i) => {
const c = getSpaceCoords(MonoState.pos[pk] || 0);
if (Engine3D.carMeshes && Engine3D.carMeshes[pk]) {
Engine3D.carMeshes[pk].position.set(c.x + (i === 0 ? -0.35 : 0.35), 0.14, c.z);
}
});
}
function countSuiteOwned(ownerKey, suiteName) {
return MONOPOLY_SPACES.filter(s => s.suite === suiteName && MonoState.owners[s.id] === ownerKey).length;
}
function countRailroadsOwned(ownerKey) {
return MONOPOLY_SPACES.filter(s => s.type === "rail" && MonoState.owners[s.id] === ownerKey).length;
}
function countUtilitiesOwned(ownerKey) {
return MONOPOLY_SPACES.filter(s => s.type === "util" && MonoState.owners[s.id] === ownerKey).length;
}
function drawZoneCardWithReward(catId, zoneNum, coinReward, headerLabel) {
const z = Math.min(3, Math.max(1, Number(zoneNum) || 1));
let cardObj = null;
if (typeof window.getExistingCardsForCategoryAndZone === "function") {
const pool = window.getExistingCardsForCategoryAndZone(catId, z);
if (pool.length > 0) cardObj = pool.at(Math.floor(Math.random() * pool.length));
}
if (!cardObj && typeof drawRandomCategoryCard === "function") {
cardObj = drawRandomCategoryCard(catId);
}
if (!cardObj) {
cardObj = {
text: Zone ${z} ${catId.toUpperCase()} Challenge: Share a passionate ${10 * z}-second kiss and whisper your favorite desire!,
category: catId,
zone: z
};
}
const enriched = Object.assign({}, cardObj, {
category: catId,
zone: z,
title: headerLabel || ${catId.toUpperCase()} • Zone ${z}
});
if (typeof openCardPresentationModal === "function") {
openCardPresentationModal(enriched, false);
}
setTimeout(() => {
const modalBox = document.querySelector("#cardPresentationModal .modal") || document.getElementById("cardPresentationModal");
if (!modalBox) return;
let doneBar = document.getElementById("monoCardCompleteBar");
if (!doneBar) {
doneBar = document.createElement("div");
doneBar.id = "monoCardCompleteBar";
doneBar.style.cssText = "display:flex; justify-content:center; margin-top:8px;";
modalBox.appendChild(doneBar);
}
doneBar.innerHTML = "";
const doneBtn = document.createElement("button");
doneBtn.type = "button";
doneBtn.className = "btn btn-gold";
doneBtn.style.cssText = "font-size:0.82rem; padding:8px 14px; font-weight:800;";
doneBtn.textContent = ✅ Card Completed (+${coinReward} Love Coins);
doneBtn.onclick = () => {
if (typeof awardCoins === "function") awardCoins(coinReward, headerLabel || "Monopoly Card");
doneBtn.textContent = 🪙 +${coinReward} Love Coins Awarded!;
doneBtn.disabled = true;
};
doneBar.appendChild(doneBtn);
}, 90);
}
window.handleRomanticMonopolyMove = function(rollTotal) {
const turn = (window.game && game.turn) || "p1";
const diceVal = Number(rollTotal) || (Math.floor(Math.random() * 6) + Math.floor(Math.random() * 6) + 2);
MonoState.lastRoll = diceVal;
if (MonoState.inDogHouse[turn]) {
const payBail = confirm(🐶 You are in THE DOG HOUSE!\n\nTap OK to pay 25 Love Coins (or do a 10-second kiss apology) to get out and move ${diceVal} spaces!);
if (!payBail) {
if (typeof showToastBanner === "function") showToastBanner("🐶 Still in The Dog House", "Stay cozy until next turn!");
syncMonoStateToPartner();
return;
}
MonoState.inDogHouse[turn] = false;
}
const oldPos = MonoState.pos[turn] || 0;
const rawNext = oldPos + diceVal;
if (rawNext >= 40) {
MonoState.laps[turn] = (MonoState.laps[turn] || 0) + 1;
if (typeof awardCoins === "function") awardCoins(50, "Passed GO: First Spark!");
if (typeof showToastBanner === "function") {
showToastBanner("🏁 Passed GO!", +50 Love Coins! (Lap ${MonoState.laps[turn]} — Sexy Chests upgraded!));
}
}
const newPos = rawNext % 40;
MonoState.pos[turn] = newPos;
const space = MONOPOLY_SPACES.at(newPos);
const coords = getSpaceCoords(newPos);
if (window.Engine3D && Engine3D.carMeshes && Engine3D.carMeshes[turn]) {
Engine3D.carMeshes[turn].position.set(coords.x + (turn === "p1" ? -0.35 : 0.35), 0.14, coords.z);
}
if (space.type === "go") {
if (typeof awardCoins === "function") awardCoins(50, "Landed on GO!");
if (typeof showToastBanner === "function") showToastBanner("🏁 GO: First Spark", "+50 Love Coins bonus!");
} else if (space.type === "jail") {
if (typeof showToastBanner === "function") showToastBanner("🐶 Visiting The Dog House", "Just passing by—give your partner a quick wink!");
} else if (space.type === "gotojail") {
MonoState.pos[turn] = 10;
MonoState.inDogHouse[turn] = true;
const jCoords = getSpaceCoords(10);
if (window.Engine3D && Engine3D.carMeshes && Engine3D.carMeshes[turn]) {
Engine3D.carMeshes[turn].position.set(jCoords.x, 0.14, jCoords.z);
}
if (typeof showToastBanner === "function") showToastBanner("🚔 Sent to The Dog House!", "Moved straight to Space 10—apology dare or 25 coins next turn!");
} else if (space.type === "vacation") {
const jackpot = (Math.floor(Math.random() * 9) + 2) * 10;
if (typeof awardCoins === "function") awardCoins(jackpot, "Romantic Vacation Jackpot");
if (typeof showToastBanner === "function") showToastBanner("🌴 Romantic Vacation!", Free Parking Jackpot: +${jackpot} Love Coins!);
} else if (space.type === "chest" || space.type === "chance") {
const lapsPassed = Math.max(MonoState.laps.p1 || 0, MonoState.laps.p2 || 0);
const scaledZone = lapsPassed >= 2 ? 3 : (lapsPassed === 1 ? 2 : 1);
const reward = scaledZone * 20;
drawZoneCardWithReward("spicy", scaledZone, reward, ${space.name} (Lap ${lapsPassed} → Zone ${scaledZone}));
} else if (space.type === "util") {
const owner = MonoState.owners[space.id];
if (!owner) {
if (confirm(⚡ ${space.name}\n\nUnowned Utility! Buy for ${space.price} Love Coins?)) {
MonoState.owners[space.id] = turn;
buildSquareMonopolyBoard3D();
}
} else {
const utilsOwned = countUtilitiesOwned(owner);
const mult = utilsOwned >= 2 ? 10 : 5;
const utilCoins = diceVal * mult;
drawZoneCardWithReward("dare", utilsOwned >= 2 ? 2 : 1, utilCoins, ${space.name} (Rolled ${diceVal} × ${mult}));
}
} else if (space.type === "rail") {
const owner = MonoState.owners[space.id];
if (!owner) {
if (confirm(🚂 ${space.name}\n\nBuy this Romantic Railroad for ${space.price} Love Coins?\n(1=Z1, 2=Z2, 3=Z3, 4=Z3 + 2x Payout!))) {
MonoState.owners[space.id] = turn;
buildSquareMonopolyBoard3D();
}
} else {
const rrCount = countRailroadsOwned(owner);
const zone = Math.min(3, Math.max(1, rrCount));
const baseReward = zone * 20;
const finalReward = rrCount >= 4 ? baseReward * 2 : baseReward;
drawZoneCardWithReward("romantic", zone, finalReward, ${space.name} (${rrCount}/4 Railroads → Zone ${zone}${rrCount >= 4 ? " • 2X PAYOUT!" : ""}));
}
} else if (space.type === "prop") {
const owner = MonoState.owners[space.id];
if (!owner) {
const suiteCount = countSuiteOwned(turn, space.suite);
if (confirm(💖 ${space.name} (${space.suite.toUpperCase()} Suite)\n\nBuy for ${space.price} Love Coins?\n(You currently own ${suiteCount}/3 in this suite: 1=Z1, 2=Z2, 3=Z3 card))) {
MonoState.owners[space.id] = turn;
buildSquareMonopolyBoard3D();
}
} else {
const suiteCount = countSuiteOwned(owner, space.suite);
const zone = Math.min(3, Math.max(1, suiteCount));
const reward = zone * 20;
drawZoneCardWithReward("romantic", zone, reward, ${space.name} (${suiteCount}/3 in Suite → Zone ${zone}));
}
}
syncMonoStateToPartner();
};
const origHandlePkt = window.handleIncomingNetPacket;
if (typeof origHandlePkt === "function") {
window.handleIncomingNetPacket = function(pkt) {
if (pkt && pkt.type === "MONO_STATE_SYNC" && pkt.state) {
Object.assign(MonoState.pos, pkt.state.pos || {});
Object.assign(MonoState.laps, pkt.state.laps || {});
Object.assign(MonoState.inDogHouse, pkt.state.inDogHouse || {});
MonoState.owners = Object.assign({}, pkt.state.owners || {});
if (window.game && pkt.state.turn) game.turn = pkt.state.turn;
if (MonoState.active) buildSquareMonopolyBoard3D();
return;
}
return origHandlePkt.apply(this, arguments);
};
}
const prevLaunch = window.launchBoard;
if (typeof prevLaunch === "function") {
window.launchBoard = function(mode) {
const res = prevLaunch.apply(this, arguments);
const isMono = String(mode || (window.game && game.mode) || "").toLowerCase().includes("mono");
MonoState.active = isMono;
if (isMono) {
setTimeout(() => {
const lifeGrp = window.Engine3D && Engine3D.scene && Engine3D.scene.getObjectByName("expandedLifeBoardGroup");
if (lifeGrp) lifeGrp.visible = false;
buildSquareMonopolyBoard3D();
}, 220);
}
return res;
};
}
const prevRollDice = window.rollDice;
if (typeof prevRollDice === "function") {
window.rollDice = function() {
if (MonoState.active || (window.game && String(game.mode || "").toLowerCase().includes("mono"))) {
const d1 = Math.floor(Math.random() * 6) + 1;
const d2 = Math.floor(Math.random() * 6) + 1;
window.handleRomanticMonopolyMove(d1 + d2);
if (window.game) game.turn = game.turn === "p1" ? "p2" : "p1";
syncMonoStateToPartner();
return;
}
return prevRollDice.apply(this, arguments);
};
}
})();
"""
mono_mod.write_text(monopoly_js, encoding="utf-8")
print(f"[5/7] Wrote 40-Space Square Romantic Monopoly -> {mono_mod.name}")

==============================================================================


PART 6: WRITE ARTICULATED 3D COUPLE AVATARS & CHARACTER STUDIO (js/13_character_creator_avatars.js)


==============================================================================

avatar_mod = js_dir / "13_character_creator_avatars.js"
avatar_js = r"""// ============================================================================
// ARTICULATED 3D COUPLE AVATARS & CHARACTER CREATION STUDIO (WITH 2-PHONE SYNC)
// ============================================================================
(function() {
const DEFAULT_AVATARS = {
p1: { name: "Partner 1", skin: "#f1c27d", hair: "#3b2314", hairStyle: "short", top: "#ec4899", bottom: "#1e293b", height: 1.04 },
p2: { name: "Partner 2", skin: "#ffdbac", hair: "#6b3e26", hairStyle: "long",  top: "#38bdf8", bottom: "#0f172a", height: 0.98 }
};
function getAvatarPrefs() {
if (typeof appData !== "object" || !appData) return JSON.parse(JSON.stringify(DEFAULT_AVATARS));
if (!appData.avatarStyles) appData.avatarStyles = JSON.parse(JSON.stringify(DEFAULT_AVATARS));
if (!appData.avatarStyles.p1) appData.avatarStyles.p1 = Object.assign({}, DEFAULT_AVATARS.p1);
if (!appData.avatarStyles.p2) appData.avatarStyles.p2 = Object.assign({}, DEFAULT_AVATARS.p2);
if (appData.p1Name) appData.avatarStyles.p1.name = appData.p1Name;
if (appData.p2Name) appData.avatarStyles.p2.name = appData.p2Name;
return appData.avatarStyles;
}
function buildArticulatedCharacterMesh(style, slotKey) {
const group = new THREE.Group();
group.name = "customCoupleAvatar_" + slotKey;
const skinMat = new THREE.MeshStandardMaterial({ color: style.skin || "#f1c27d", roughness: 0.55 });
const hairMat = new THREE.MeshStandardMaterial({ color: style.hair || "#3b2314", roughness: 0.65 });
const topMat = new THREE.MeshPhysicalMaterial({ color: style.top || "#ec4899", roughness: 0.35, clearcoat: 0.35 });
const bottomMat = new THREE.MeshStandardMaterial({ color: style.bottom || "#1e293b", roughness: 0.5 });
const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 });
const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
[-0.1, 0.1].forEach(lx => {
const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.56, 14), bottomMat);
leg.position.set(lx, 0.32, 0);
const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.19), shoeMat);
shoe.position.set(lx, 0.035, 0.03);
group.add(leg, shoe);
});
const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.18, 16), bottomMat);
hips.position.y = 0.64;
const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.44, 16), topMat);
torso.position.y = 0.94;
group.add(hips, torso);
[-0.23, 0.23].forEach((ax, idx) => {
const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.44, 12), topMat);
arm.position.set(ax, 0.92, 0);
arm.rotation.z = idx === 0 ? 0.14 : -0.14;
const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 12), skinMat);
hand.position.set(ax * 1.12, 0.69, 0);
group.add(arm, hand);
});
const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.1, 12), skinMat);
neck.position.y = 1.2;
const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 22, 22), skinMat);
head.position.y = 1.36;
group.add(neck, head);
[-0.058, 0.058].forEach(ex => {
const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), eyeMat);
eye.position.set(ex, 1.38, 0.148);
group.add(eye);
});
const hairCap = new THREE.Mesh(
new THREE.SphereGeometry(0.178, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.58),
hairMat
);
hairCap.position.y = 1.37;
hairCap.rotation.x = -0.18;
group.add(hairCap);
if (style.hairStyle === "long") {
const backHair = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.12), hairMat);
backHair.position.set(0, 1.18, -0.11);
group.add(backHair);
} else if (style.hairStyle === "bun") {
const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), hairMat);
bun.position.set(0, 1.54, -0.06);
group.add(bun);
}
const sc = Number(style.height) || 1.0;
group.scale.setScalar(sc);
return group;
}
window.rebuildHouseCoupleAvatars = function() {
if (!window.Home3D || !Home3D.scene || !window.THREE) return;
const prefs = getAvatarPrefs();
["partner2CompanionAvatar", "customCoupleAvatar_p1", "customCoupleAvatar_p2"].forEach(oldName => {
const old = Home3D.scene.getObjectByName(oldName);
if (old) Home3D.scene.remove(old);
});
Home3D.scene.traverse(obj => {
if (obj.name && (obj.name === "p1Avatar" || obj.name === "p2Avatar" || obj.name === "partner2Avatar")) {
obj.visible = false;
}
});
const p1Avatar = buildArticulatedCharacterMesh(prefs.p1, "p1");
p1Avatar.position.set(-0.48, 0.02, 0.25);
p1Avatar.rotation.y = 0.22;
const p2Avatar = buildArticulatedCharacterMesh(prefs.p2, "p2");
p2Avatar.position.set(0.48, 0.02, 0.25);
p2Avatar.rotation.y = -0.22;
Home3D.scene.add(p1Avatar, p2Avatar);
};
let charRenderer = null, charScene = null, charCam = null, charAnim = null;
window.openCharacterCreationStudio = function(initialSlot) {
const prefs = getAvatarPrefs();
let activeSlot = initialSlot || "p1";
let modal = document.getElementById("characterCreationStudioModal");
if (!modal) {
modal = document.createElement("div");
modal.id = "characterCreationStudioModal";
modal.className = "modal-backdrop";
modal.style.zIndex = "10025";
const box = document.createElement("div");
box.className = "modal";
box.style.cssText = "max-width:450px; border-color:#f43f5e;";
box.innerHTML =
'' +
'👤 Character Creation Studio' +
'✕' +
'' +
'' +
'Partner 1' +
'Partner 2' +
'' +
'' +
'' +
'' +
'' +
'Display Name' +
'Hair StyleShort / CropLong FlowingHigh Bun' +
'Skin Tone' +
'Hair Color' +
'Top / Outfit Color' +
'Bottoms Color' +
'' +
'✨ Save & Sync Both Avatars';
modal.appendChild(box);
document.body.appendChild(modal);
document.getElementById("closeCharStudioBtn").onclick = () => {
modal.classList.remove("open");
if (charAnim) cancelAnimationFrame(charAnim);
};
}
function syncFormFromSlot() {
const st = prefs[activeSlot];
const t1 = document.getElementById("charTabP1");
const t2 = document.getElementById("charTabP2");
t1.textContent = prefs.p1.name || "Partner 1";
t2.textContent = prefs.p2.name || "Partner 2";
t1.style.background = activeSlot === "p1" ? "#db2777" : "#2b1525";
t2.style.background = activeSlot === "p2" ? "#0284c7" : "#2b1525";
document.getElementById("charNameInp").value = st.name || "";
document.getElementById("charHairStyleSel").value = st.hairStyle || "short";
document.getElementById("charSkinInp").value = st.skin || "#f1c27d";
document.getElementById("charHairColorInp").value = st.hair || "#3b2314";
document.getElementById("charTopColorInp").value = st.top || "#ec4899";
document.getElementById("charBottomColorInp").value = st.bottom || "#1e293b";
renderStudioAvatar(st);
}
function updateSlotFromForm() {
const st = prefs[activeSlot];
st.name = document.getElementById("charNameInp").value.trim() || (activeSlot === "p1" ? "Partner 1" : "Partner 2");
st.hairStyle = document.getElementById("charHairStyleSel").value;
st.skin = document.getElementById("charSkinInp").value;
st.hair = document.getElementById("charHairColorInp").value;
st.top = document.getElementById("charTopColorInp").value;
st.bottom = document.getElementById("charBottomColorInp").value;
if (typeof appData === "object" && appData) {
if (activeSlot === "p1") appData.p1Name = st.name;
else appData.p2Name = st.name;
}
renderStudioAvatar(st);
}
document.getElementById("charTabP1").onclick = () => { activeSlot = "p1"; syncFormFromSlot(); };
document.getElementById("charTabP2").onclick = () => { activeSlot = "p2"; syncFormFromSlot(); };
["charNameInp", "charHairStyleSel", "charSkinInp", "charHairColorInp", "charTopColorInp", "charBottomColorInp"].forEach(id => {
document.getElementById(id).oninput = updateSlotFromForm;
});
document.getElementById("saveCharStudioBtn").onclick = () => {
updateSlotFromForm();
if (typeof saveAppData === "function") saveAppData(true);
window.rebuildHouseCoupleAvatars();
if (typeof sendNetPacket === "function") {
sendNetPacket({ type: "AVATAR_STYLE_SYNC", avatarStyles: prefs });
}
modal.classList.remove("open");
if (charAnim) cancelAnimationFrame(charAnim);
if (typeof showToastBanner === "function") showToastBanner("👤 Avatars Updated!", "Both characters updated & synced!");
};
modal.classList.add("open");
syncFormFromSlot();
};
function renderStudioAvatar(style) {
const canvas = document.getElementById("charStudioCanvas");
if (!canvas || !window.THREE) return;
if (!charRenderer) {
charRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
charRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
charScene = new THREE.Scene();
charScene.background = new THREE.Color(0x180a16);
charCam = new THREE.PerspectiveCamera(40, 380 / 190, 0.1, 30);
charCam.position.set(0, 1.05, 2.55);
charCam.lookAt(0, 0.85, 0);
const hemi = new THREE.HemisphereLight(0xffe4e6, 0x1e1b2e, 1.45);
const key = new THREE.DirectionalLight(0xffffff, 1.35);
key.position.set(2, 4, 3);
charScene.add(hemi, key);
}
const old = charScene.getObjectByName("studioAvatarPreview");
if (old) charScene.remove(old);
const mesh = buildArticulatedCharacterMesh(style, "preview");
mesh.name = "studioAvatarPreview";
charScene.add(mesh);
function loop() {
charAnim = requestAnimationFrame(loop);
mesh.rotation.y += 0.015;
charRenderer.render(charScene, charCam);
}
if (charAnim) cancelAnimationFrame(charAnim);
loop();
}
const origHandleIncoming = window.handleIncomingNetPacket;
if (typeof origHandleIncoming === "function") {
window.handleIncomingNetPacket = function(pkt) {
if (pkt && pkt.type === "AVATAR_STYLE_SYNC" && pkt.avatarStyles) {
const prefs = getAvatarPrefs();
if (pkt.avatarStyles.p1) Object.assign(prefs.p1, pkt.avatarStyles.p1);
if (pkt.avatarStyles.p2) Object.assign(prefs.p2, pkt.avatarStyles.p2);
if (typeof saveAppData === "function") saveAppData(false);
window.rebuildHouseCoupleAvatars();
return;
}
return origHandleIncoming.apply(this, arguments);
};
}
function injectAvatarButton() {
const decorateBtn = Array.from(document.querySelectorAll("button")).find(b => (b.textContent || "").includes("Decorate"));
if (decorateBtn && !document.getElementById("openCharStudioHudBtn")) {
const btn = document.createElement("button");
btn.id = "openCharStudioHudBtn";
btn.type = "button";
btn.className = "btn btn-secondary";
btn.style.cssText = "padding:6px 11px; font-size:0.78rem; border-color:#f43f5e; color:#fda4af; font-weight:700;";
btn.textContent = "👤 Avatars";
btn.onclick = () => window.openCharacterCreationStudio("p1");
decorateBtn.parentElement.insertBefore(btn, decorateBtn.nextSibling);
}
setTimeout(window.rebuildHouseCoupleAvatars, 900);
}
if (document.readyState === "loading") {
window.addEventListener("DOMContentLoaded", injectAvatarButton);
} else {
injectAvatarButton();
}
})();
"""
avatar_mod.write_text(avatar_js, encoding="utf-8")
print(f"[6/7] Wrote Articulated 3D Couple Avatars & Character Studio -> {avatar_mod.name}")

==============================================================================


PART 7: REGISTER ALL JS MODULES IN INDEX.HTML, BUMP SW TO V10 & VERIFY


==============================================================================

html = index_path.read_text(encoding="utf-8")
for mod_file in sorted(js_dir.glob("*.js")):
tag = f''
if tag not in html:
html = html.replace("", f"{tag}\n", 1)
index_path.write_text(html, encoding="utf-8")
if sw_path.exists():
sw_txt = sw_path.read_text(encoding="utf-8")
sw_txt = re.sub(r'afterhours-3d-v\d+', 'afterhours-3d-v10', sw_txt)
sw_path.write_text(sw_txt, encoding="utf-8")
node_bin = shutil.which("node")
for check_path in sorted(js_dir.glob("*.js")):
src = check_path.read_text(encoding="utf-8")
assert src.count("{") == src.count("}"), f"Unbalanced braces in {check_path.name}"
assert src.count("(") == src.count(")"), f"Unbalanced parens in {check_path.name}"
assert src.count("[") == src.count("]"), f"Unbalanced brackets in {check_path.name}"
if node_bin:
subprocess.run([node_bin, "--check", str(check_path)], check=True)
print("[7/7] Registered all modules, bumped sw.js to v10, and passed all JS syntax checks!")