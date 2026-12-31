import re
from pathlib import Path

ROOT = Path.cwd()
index_path = ROOT / "index.html"
if not index_path.exists():
    raise SystemExit("index.html not found in " + str(ROOT))

html = index_path.read_text(encoding="utf-8")

# Remove any older RelaySync block if already inserted so we replace cleanly
html = re.sub(
    r"<!-- ROCK-SOLID 2-PHONE CHAT & SYNC RELAY.*?</script>\s*<script>.*?</script>",
    "",
    html,
    flags=re.DOTALL
)

relay_and_push_patch = """
<!-- ROCK-SOLID 2-PHONE CHAT & SYNC RELAY + NTFY LOCK-SCREEN PUSH -->
<script src="https://unpkg.com"></script>
<script>
(function() {
  const RELAY_BROKERS = [
    "wss://" + "broker.emqx.io" + ":8084/mqtt",
    "wss://" + "hivemq.com" + ":8884/mqtt"
  ];

  const RelaySync = {
    client: null,
    roomCode: "",
    clientId: "ah3d_" + Math.random().toString(36).slice(2, 10),
    outbox: [],
    seenIds: new Set(),
    connected: false,
    brokerIdx: 0
  };

  function getRoomTopic(code) {
    return "afterhours3d/v1/room/" + String(code || "").trim().toUpperCase();
  }

  // Send true OS lock-screen notification via ntfy.sh so closed/locked phones alert immediately
  function sendLockScreenPush(chatPayload) {
    const topic = (localStorage.getItem("afterHoursNtfyTopic") || "").trim();
    if (!topic || !chatPayload) return;
    const senderName = chatPayload.name || (chatPayload.sender === "p2" ? (appData?.p2Name || "Partner 2") : (appData?.p1Name || "Partner 1"));
    const bodyText = String(chatPayload.text || "New message in AfterHours 3D").slice(0, 240);
    const appUrl = window.location.origin + window.location.pathname;

    try {
      fetch("https://" + "ntfy.sh" + "/" + encodeURIComponent(topic), {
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
      const env = RelaySync.outbox.shift();
      try {
        RelaySync.client.publish(topic, JSON.stringify(env), { qos: 1 });
      } catch (e) {
        RelaySync.outbox.unshift(env);
        break;
      }
    }
  }

  function connectRelayRoom(code) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode || typeof mqtt === "undefined") return;
    if (RelaySync.client && RelaySync.roomCode === cleanCode && RelaySync.connected) return;

    RelaySync.roomCode = cleanCode;
    if (RelaySync.client) {
      try { RelaySync.client.end(true); } catch (e) {}
      RelaySync.client = null;
      RelaySync.connected = false;
    }

    const brokerUrl = RELAY_BROKERS[RelaySync.brokerIdx % RELAY_BROKERS.length];
    const client = mqtt.connect(brokerUrl, {
      clientId: RelaySync.clientId + "_" + Date.now().toString(36),
      clean: true,
      reconnectPeriod: 2000,
      connectTimeout: 8000,
      keepalive: 20
    });
    RelaySync.client = client;

    client.on("connect", () => {
      RelaySync.connected = true;
      client.subscribe(getRoomTopic(cleanCode), { qos: 1 }, () => {
        flushOutbox();
        if (typeof updateNetHudBadges === "function") {
          updateNetHudBadges("Connected (" + cleanCode + ")");
        }
        // Share ntfy topic with partner phone automatically if set on this phone
        const myTopic = (localStorage.getItem("afterHoursNtfyTopic") || "").trim();
        if (myTopic) {
          sendNetPacket({ type: "NTFY_TOPIC_SYNC", topic: myTopic });
        }
      });
    });

    client.on("reconnect", () => {
      RelaySync.connected = true;
      client.subscribe(getRoomTopic(cleanCode), { qos: 1 });
    });

    client.on("close", () => { RelaySync.connected = false; });
    client.on("error", () => { RelaySync.connected = false; RelaySync.brokerIdx++; });

    client.on("message", (topic, payloadBuf) => {
      try {
        const env = JSON.parse(payloadBuf.toString());
        if (!env || env.sender === RelaySync.clientId) return;
        if (env.mid && RelaySync.seenIds.has(env.mid)) return;
        if (env.mid) {
          RelaySync.seenIds.add(env.mid);
          if (RelaySync.seenIds.size > 300) {
            const first = RelaySync.seenIds.values().next().value;
            RelaySync.seenIds.delete(first);
          }
        }
        const pkt = env.pkt;
        if (!pkt) return;

        // Auto-sync ntfy push topic from partner phone
        if (pkt.type === "NTFY_TOPIC_SYNC" && pkt.topic) {
          localStorage.setItem("afterHoursNtfyTopic", pkt.topic.trim());
          const inp = document.getElementById("ntfyTopicInput");
          if (inp) inp.value = pkt.topic.trim();
          return;
        }

        // Handle incoming CHAT messages directly even if PeerJS WebRTC is asleep
        if (pkt.type === "CHAT" && pkt.payload) {
          if (Array.isArray(window.chatHistory)) {
            const dup = chatHistory.some(m => m.id && m.id === pkt.payload.id);
            if (!dup) {
              chatHistory.push(pkt.payload);
              localStorage.setItem("afterHoursChat", JSON.stringify(chatHistory));
              if (typeof renderHarmonyChat === "function") renderHarmonyChat();
              if (typeof renderQuickChatLog === "function") renderQuickChatLog();
              if (typeof playTone === "function") playTone(660, 0.14);
              if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
            }
          }
          return;
        }

        if (typeof handleIncomingNetPacket === "function") {
          handleIncomingNetPacket(pkt);
        } else if (NetSync && NetSync.conn && typeof NetSync.conn.emit === "function") {
          NetSync.conn.emit("data", pkt);
        }
      } catch (e) {}
    });
  }

  // Wrap sendNetPacket so EVERY chat message sends via PeerJS + MQTT Relay + ntfy.sh Lock-Screen Push
  const origSendNetPacket = window.sendNetPacket;
  window.sendNetPacket = function(pkt) {
    if (typeof origSendNetPacket === "function") {
      try { origSendNetPacket.apply(this, arguments); } catch (e) {}
    }
    if (!pkt || pkt.type === "PING" || pkt.type === "PONG") return;

    if (pkt.type === "CHAT" && pkt.payload) {
      sendLockScreenPush(pkt.payload);
    }

    const saved = JSON.parse(localStorage.getItem("afterHoursSavedRoom") || "null");
    const code = (window.NetSync && NetSync.code) || (saved && saved.code) || RelaySync.roomCode;
    if (!code) return;

    const env = {
      sender: RelaySync.clientId,
      mid: RelaySync.clientId + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      pkt
    };
    RelaySync.outbox.push(env);
    if (RelaySync.connected) flushOutbox();
    else connectRelayRoom(code);
  };

  // Inject Lock-Screen Push Topic input into #twoPhoneModal so you can set/edit it anytime
  window.addEventListener("DOMContentLoaded", () => {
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
        if (val) sendNetPacket({ type: "NTFY_TOPIC_SYNC", topic: val });
        if (typeof showToastBanner === "function") showToastBanner("🔔 Push Topic Saved", val ? ("Alerts active for: " + val) : "Lock-screen alerts cleared");
      };
    }
  });

  const origHost = window.openHostPeerWithCode;
  if (typeof origHost === "function") {
    window.openHostPeerWithCode = function(code) {
      localStorage.setItem("afterHoursSavedRoom", JSON.stringify({ code, role: "host" }));
      connectRelayRoom(code);
      return origHost.apply(this, arguments);
    };
  }

  const origJoin = window.joinTwoPhoneRoom;
  if (typeof origJoin === "function") {
    window.joinTwoPhoneRoom = function() {
      const res = origJoin.apply(this, arguments);
      const inp = document.getElementById("joinRoomInput") || document.getElementById("roomCodeInput");
      const code = (window.NetSync && NetSync.code) || (inp && inp.value);
      if (code) {
        localStorage.setItem("afterHoursSavedRoom", JSON.stringify({ code: code.trim().toUpperCase(), role: "guest" }));
        connectRelayRoom(code);
      }
      return res;
    };
  }

  function wakeRelay() {
    const saved = JSON.parse(localStorage.getItem("afterHoursSavedRoom") || "null");
    if (saved && saved.code) {
      connectRelayRoom(saved.code);
      flushOutbox();
    }
  }

  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wakeRelay(); });
  window.addEventListener("pageshow", wakeRelay);
  window.addEventListener("online", wakeRelay);
  setTimeout(wakeRelay, 800);
})();
</script>
"""

html = html.replace("</body>", relay_and_push_patch + "\n</body>", 1)
index_path.write_text(html, encoding="utf-8")
print("Updated index.html with MQTT WebSocket Relay + ntfy.sh Lock-Screen Push Notifications!")
