// ============================================================================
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
      const savedRole = role || "host";
      const partnerSlot = (typeof NetSync !== "undefined" && NetSync.partnerSlot) ||
        (savedRole === "guest" ? "partner2" : "partner1");
      const saved = { code: clean, role: savedRole, partnerSlot };
      localStorage.setItem("afterHoursSavedRoom", JSON.stringify(saved));
      sessionStorage.setItem("afterHoursSavedRoom", JSON.stringify(saved));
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
