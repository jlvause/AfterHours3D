function renderChatMessages() {
  const box = document.getElementById("chatMessagesList");
  if (!box) return;
  box.innerHTML = chatHistory.map((m, idx) => {
    const v = m.voucher;
    const vHtml = v ? '<div class="chat-voucher-card"><strong style="color:var(--gold);">' + escapeHtml(v.title) + '</strong><div style="font-size:0.78rem;color:var(--muted);margin-top:3px;">' + escapeHtml(v.desc) + '</div>' +
      (v.status ? '<div class="chat-voucher-status">' + escapeHtml(v.status) + '</div>' : '<div class="chat-voucher-actions"><button class="btn btn-gold" style="padding:4px 8px;font-size:0.74rem;" onclick="respondToChatVoucher(' + idx + ',\'approve\')">✅ Approve</button><button class="btn btn-secondary" style="padding:4px 8px;font-size:0.74rem;" onclick="respondToChatVoucher(' + idx + ',\'alt\')">🕒 Suggest Time</button></div>') + '</div>' : '';
    const pingHtml = m.locPingTarget ? '<div style="margin-top:6px;"><button class="btn btn-gold" style="padding:4px 9px;font-size:0.74rem;" onclick="checkInCurrentPlace(\'' + m.locPingTarget + '\')">📍 Share My Location Now</button></div>' : '';
    return '<div class="chat-bubble ' + m.sender + '"><div style="font-size:0.7rem;opacity:0.75;margin-bottom:2px;"><strong>' + escapeHtml(m.name) + '</strong> • ' + escapeHtml(m.time) + '</div><div>' + escapeHtml(m.text).replace(/\n/g, "<br>") + '</div>' + vHtml + pingHtml + (m.coachNote ? '<div class="chat-coach-note">💡 ' + escapeHtml(m.coachNote) + '</div>' : '') + '</div>';
  }).join("");
  box.scrollTop = box.scrollHeight;
  if (typeof renderQuickChatLog === "function") renderQuickChatLog();
}

function toggleQuickChatDock(forceOpen) {
  const dock = document.getElementById("quickChatDock");
  if (!dock) return;
  const isOpen = typeof forceOpen === "boolean" ? forceOpen : dock.classList.contains("minimized");
  dock.classList.toggle("minimized", !isOpen);
  const header = document.getElementById("quickChatHeader");
  const icon = document.getElementById("qchatToggleIcon");
  if (header) header.setAttribute("aria-expanded", String(isOpen));
  if (icon) icon.textContent = isOpen ? "−" : "＋";
  if (isOpen) {
    renderQuickChatLog();
    const input = document.getElementById("quickChatInput");
    if (input) input.focus();
  }
}
window.toggleQuickChatDock = toggleQuickChatDock;

function renderQuickChatLog() {
  const log = document.getElementById("quickChatLog");
  const history = getQuickChatHistory();
  if (!log) return;
  log.innerHTML = history.slice(-30).map(message =>
    '<div class="qchat-msg ' + (message.sender === "p2" ? "p2" : "") + '"><strong>' +
    escapeHtml(message.name || "Partner") + ':</strong> ' + escapeHtml(message.text || "") + "</div>"
  ).join("");
  log.scrollTop = log.scrollHeight;
}
window.renderQuickChatLog = renderQuickChatLog;

function getQuickChatHistory() {
  const history = Array.isArray(window.chatHistory) ? window.chatHistory : (Array.isArray(chatHistory) ? chatHistory : []);
  if (chatHistory !== history) chatHistory = history;
  if (window.chatHistory !== history) window.chatHistory = history;
  return history;
}

function setupQuickChatDock() {
  const dock = document.getElementById("quickChatDock");
  const header = document.getElementById("quickChatHeader");
  if (!dock || !header || header.dataset.dragBound === "true") return;
  header.dataset.dragBound = "true";
  let drag = null;
  let suppressClickUntil = 0;
  const clampPosition = (left, top) => ({
    left: Math.max(0, Math.min(left, window.innerWidth - dock.offsetWidth)),
    top: Math.max(0, Math.min(top, window.innerHeight - dock.offsetHeight))
  });
  header.addEventListener("pointerdown", event => {
    if (event.button !== undefined && event.button !== 0) return;
    const rect = dock.getBoundingClientRect();
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top, moved: false };
    if (header.setPointerCapture) header.setPointerCapture(event.pointerId);
  });
  header.addEventListener("pointermove", event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    const point = clampPosition(drag.left + dx, drag.top + dy);
    dock.style.left = point.left + "px";
    dock.style.top = point.top + "px";
    dock.style.right = "auto";
    dock.style.bottom = "auto";
    event.preventDefault();
  });
  const finishDrag = event => {
    if (!drag || (event && drag.id !== event.pointerId)) return;
    if (drag.moved) suppressClickUntil = Date.now() + 400;
    drag = null;
  };
  header.addEventListener("pointerup", finishDrag);
  header.addEventListener("pointercancel", finishDrag);
  header.addEventListener("click", event => {
    if (Date.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
      suppressClickUntil = 0;
      return;
    }
    toggleQuickChatDock();
  });
  header.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleQuickChatDock();
    }
  });
  window.addEventListener("resize", () => {
    if (dock.style.left || dock.style.top) {
      const rect = dock.getBoundingClientRect();
      const point = clampPosition(rect.left, rect.top);
      dock.style.left = point.left + "px";
      dock.style.top = point.top + "px";
    }
  });
  renderQuickChatLog();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setupQuickChatDock);
else setupQuickChatDock();

function sendQuickChatMessage(openShareSheet) {
  const input = document.getElementById("quickChatInput");
  const text = input ? input.value.trim() : "";
  if (!text) return;
  const slot = typeof NetSync !== "undefined" && NetSync.partnerSlot === "partner2" ? "p2" : "p1";
  const senderName = slot === "p1" ? appData.p1Name : appData.p2Name;
  const message = {
    sender: slot,
    name: senderName,
    text,
    timestamp: Date.now(),
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
  };
  const history = getQuickChatHistory();
  history.push(message);
  window.chatHistory = history;
  localStorage.setItem("afterHoursChat", JSON.stringify(history));
  renderQuickChatLog();
  sendNetPacket({ type: "CHAT", payload: message });
  input.value = "";
  if (!openShareSheet) return;
  if (navigator.share) {
    try {
      navigator.share({ text }).catch(error => {
        if (error && error.name !== "AbortError") showToastBanner("Share unavailable", "The message was sent in AfterHours chat.");
      });
    } catch (error) {
      showToastBanner("Share unavailable", "The message was sent in AfterHours chat.");
    }
  } else {
    const smsLink = document.createElement("a");
    smsLink.href = "sms:?body=" + encodeURIComponent(text);
    smsLink.click();
  }
}
window.sendQuickChatMessage = sendQuickChatMessage;

async function rewriteQuickChatFlirty() {
  const input = document.getElementById("quickChatInput");
  if (!input || !input.value.trim()) return;
  const original = input.value.trim();
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  if (apiKey) {
    try {
      const response = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Rewrite this message to sound warm, playful, and flirty while keeping its meaning. Output only the rewritten message:\n" + original }] }] })
      });
      const data = await response.json();
      const rewritten = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (rewritten) {
        input.value = rewritten;
        return;
      }
    } catch (error) {
      console.warn("Quick Chat rewrite failed.", error);
    }
  }
  input.value = original + " 😘✨";
}
window.rewriteQuickChatFlirty = rewriteQuickChatFlirty;

async function generateSweetIdea() {
  const btn = document.getElementById("sweetIdeaBtn"), box = document.getElementById("chatInputBox");
  btn.disabled = true; btn.textContent = "Thinking...";
  const ideas = ["Hey love, just wanted to pause my day and tell you how grateful I am for you ❤️", "Can I bring you your favorite snack or drink tonight and give you a 10-minute shoulder rub? ✨", "Counting down the hours until I get to wrap my arms around you tonight 💕"];
  let pick = ideas[Math.floor(Math.random() * ideas.length)];
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  if (apiKey) {
    try {
      const res = await fetch(getGeminiEndpoint(apiKey), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: "Write ONE short, warm, affectionate text message (1-2 sentences) to send to a romantic partner right now." }] }] })
      });
      const data = await res.json(); const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (txt) pick = txt;
    } catch (e) {}
  }
  box.value = pick; btn.disabled = false; btn.textContent = "✨ Sweet Idea";
}

async function sendHarmonyMessage() {
  const inp = document.getElementById("chatInputBox"), raw = inp.value.trim();
  if (!raw) return;
  const senderKey = document.getElementById("chatSenderSelect").value;
  const senderName = senderKey === "p1" ? appData.p1Name : appData.p2Name;
  const flirtyOn = document.getElementById("flirtyFilterToggle").checked;
  const apiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();

  if (/\b(shut up|stupid|idiot|hate you|you always|you never|whatever|pathetic)\b/i.test(raw)) {
    alert("🛡️ Love-Tone Filter Pause: Let's soften that phrasing into an 'I-statement' so your partner feels safe hearing you ❤️");
    return;
  }

  if (flirtyOn) {
    let flirtyVersion = raw + " 😘✨";
    if (apiKey) {
      try {
        const res = await fetch(getGeminiEndpoint(apiKey), {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: "Rewrite this partner text to sound playfully flirty, warm, and romantic while keeping the exact meaning. Output ONLY the rewritten text:\n" + raw }] }] })
        });
        const data = await res.json(); const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (txt) flirtyVersion = txt;
      } catch (e) {}
    }
    document.getElementById("flirtyPreviewText").value = flirtyVersion;
    document.getElementById("flirtyPreviewBox").style.display = "block";
    return;
  }

  inp.value = "";
  appData.coins += 10; appData.stats.coinsEarned = (appData.stats.coinsEarned || 0) + 10;
  saveAppData();
  pushSystemChatMessage(senderKey, senderName, raw, "Sent with warmth (+10 🪙).", "chat");
}

function cancelFlirtyPreview() { document.getElementById("flirtyPreviewBox").style.display = "none"; }
function confirmSendFlirtyPreview() {
  const txt = document.getElementById("flirtyPreviewText").value.trim(); if (!txt) return;
  const senderKey = document.getElementById("chatSenderSelect").value;
  const senderName = senderKey === "p1" ? appData.p1Name : appData.p2Name;
  document.getElementById("flirtyPreviewBox").style.display = "none";
  document.getElementById("chatInputBox").value = "";
  appData.coins += 10; appData.stats.coinsEarned = (appData.stats.coinsEarned || 0) + 10;
  appData.stats.flirtySent = (appData.stats.flirtySent || 0) + 1;
  saveAppData();
  pushSystemChatMessage(senderKey, senderName, txt, "Sent with Flirty Filter (+10 🪙).", "chat");
}

/* =========================================================
   11. HANDS-FREE "HEY GEMINI" VOICE COMMAND ROUTER
   ========================================================= */
let wakeWordRec = null, wakeWordActive = false;

function toggleHeyGeminiWakeWord() {
  const btn = document.getElementById("heyGeminiBtn");
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (wakeWordActive) {
    wakeWordActive = false;
    if (wakeWordRec) try { wakeWordRec.stop(); } catch (e) {}
    btn.textContent = "🎙️ Hey Gemini: OFF"; btn.classList.remove("btn-gold"); btn.classList.add("btn-secondary");
    return;
  }
  if (!SpeechRecognition) return alert("Voice recognition requires Chrome, Edge, or Safari over Live Server / HTTPS.");
  wakeWordRec = new SpeechRecognition(); wakeWordRec.continuous = true; wakeWordRec.interimResults = false; wakeWordRec.lang = "en-US";
  wakeWordRec.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (!event.results[i].isFinal) continue;
      const heard = event.results[i][0].transcript.trim();
      const wakeMatch = heard.match(/(?:hey|okay|ok)\s+gemini[,:\s]+(.+)/i);
      if (wakeMatch && wakeMatch[1]) {
        const cmd = wakeMatch[1].trim();
        playTone(820, 0.14);
        showToastBanner("🎙️ Heard Command:", "\"" + cmd + "\"");
        executeGeminiVoiceCommand(cmd);
      }
    }
  };
  wakeWordRec.onend = () => { if (wakeWordActive) try { wakeWordRec.start(); } catch (e) {} };
  wakeWordRec.start(); wakeWordActive = true;
  btn.textContent = "🎙️ Hey Gemini: ON"; btn.classList.remove("btn-secondary"); btn.classList.add("btn-gold");
  showToastBanner("🎙️ Voice Mode Active", "Say \"Hey Gemini, post to our board...\" or \"Hey Gemini, send a message...\"");
}

async function executeGeminiVoiceCommand(commandText) {
  const senderKey = (typeof NetSync !== "undefined" && NetSync.role === "guest") ? "p2" : "p1";
  const senderName = senderKey === "p1" ? appData.p1Name : appData.p2Name;
  const low = commandText.toLowerCase();

  if (/\b(board|wall|myspace|post)\b/.test(low)) {
    const clean = commandText.replace(/^(post to (our |the )?(board|wall|myspace)( saying| that)?)/i, "").trim() || commandText;
    appData.mySpace.bulletins.unshift({ id: Date.now(), author: senderKey, text: clean, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), hearts: 0, replies: [] });
    renderMySpace(); saveAppData(); speakVoiceConfirmation("Posted to your bulletin board.");
  } else if (/\b(grocery|groceries|shopping list)\b/.test(low)) {
    const item = commandText.replace(/^(add|put)\s+/i, "").replace(/\s+to (the )?(grocery|shopping) list$/i, "").trim();
    appData.groceries.push({ id: Date.now(), text: item, done: false });
    renderGroceries(); saveAppData(); speakVoiceConfirmation("Added " + item + " to your grocery list.");
  } else if (/\b(todo|to-do|remind|task)\b/.test(low)) {
    const task = commandText.replace(/^(add|remind me to)\s+/i, "").trim();
    appData.todos.push({ id: Date.now(), text: task, assignee: senderKey, done: false });
    renderTodos(); saveAppData(); speakVoiceConfirmation("Added to your to-do list.");
  } else if (/\b(check in|location|where i am)\b/.test(low)) {
    checkInCurrentPlace(senderKey); speakVoiceConfirmation("Checking in your current location.");
  } else {
    const msg = commandText.replace(/^(send( a)? message( to my partner)?( saying| that)?|tell my partner)/i, "").trim() || commandText;
    appData.coins += 10; saveAppData();
    pushSystemChatMessage(senderKey, senderName, msg, "Sent hands-free via Hey Gemini (+10 🪙).", "chat");
    speakVoiceConfirmation("Message sent to your partner.");
  }
}
function speakVoiceConfirmation(reply) {
  showToastBanner("🤖 Gemini Voice", reply);
  if ("speechSynthesis" in window) try { window.speechSynthesis.speak(new SpeechSynthesisUtterance(reply)); } catch (e) {}
}

/* =========================================================
   12. TWO-PHONE INTERNET SYNC (PEERJS WEBRTC + HEARTBEAT)
   ========================================================= */
const NetSync = { peer: null, conn: null, role: "solo", code: "", partnerSlot: "partner1", pingTimer: null, peerOpenTimer: null, connOpenTimer: null, reconnectTimer: null, reconnectAttempt: 0, loadingPeerJs: false, lastPong: 0, wantReconnect: false };
function persistPeerSession() {
  if (!NetSync.code || !["host", "guest"].includes(NetSync.role)) return;
  const saved = { code: NetSync.code.trim().toUpperCase(), role: NetSync.role, partnerSlot: NetSync.partnerSlot };
  try {
    localStorage.setItem("afterHoursSavedRoom", JSON.stringify(saved));
    sessionStorage.setItem("afterHoursSavedRoom", JSON.stringify(saved));
  } catch (error) {
    console.warn("Could not persist the sync room details.", error);
  }
}
function clearPersistedPeerSession() {
  try {
    localStorage.removeItem("afterHoursSavedRoom");
    sessionStorage.removeItem("afterHoursSavedRoom");
  } catch (error) {
    console.warn("Could not clear the saved sync room.", error);
  }
}
function getPersistedPeerSession() {
  try {
    const raw = localStorage.getItem("afterHoursSavedRoom") || sessionStorage.getItem("afterHoursSavedRoom");
    const saved = raw ? JSON.parse(raw) : null;
    if (!saved || !/^[A-Z0-9]{4}$/.test(String(saved.code || "").trim().toUpperCase()) || !["host", "guest"].includes(saved.role)) return null;
    return {
      code: String(saved.code).trim().toUpperCase(),
      role: saved.role,
      partnerSlot: saved.partnerSlot === "partner2" || saved.role === "guest" ? "partner2" : "partner1"
    };
  } catch (error) {
    console.warn("Could not read the saved sync room.", error);
    return null;
  }
}
function mergeCharacterStudioState(localState, incomingState, incomingNames) {
  const merged = Object.assign({}, localState || {});
  ["p1", "p2"].forEach(slot => {
    const incoming = incomingState && incomingState[slot];
    if (!incoming || typeof incoming !== "object") return;
    const current = merged[slot] && typeof merged[slot] === "object" ? merged[slot] : {};
    if (!merged[slot] || (Number(incoming.updatedAt) || 0) > (Number(current.updatedAt) || 0)) {
      merged[slot] = incoming;
      const name = incoming.name || (incomingNames && incomingNames[slot]);
      if (name) appData[slot === "p1" ? "p1Name" : "p2Name"] = name;
    }
  });
  return merged;
}
function handleAvatarNetPacket(pkt) {
  if (!pkt || (pkt.type !== "AVATAR_SYNC" && pkt.type !== "AVATAR_STATUS")) return false;
  const slot = pkt.slot;
  if (slot !== "p1" && slot !== "p2") return true;
  if (pkt.type === "AVATAR_SYNC" && pkt.avatar && typeof pkt.avatar === "object") {
    const incoming = Object.assign({}, pkt.avatar, { updatedAt: Number(pkt.updatedAt) || Date.now() });
    const current = appData.characterStudio && appData.characterStudio[slot];
    if ((Number(incoming.updatedAt) || 0) > (Number(current && current.updatedAt) || 0)) {
      appData.characterStudio = Object.assign({}, appData.characterStudio || {}, { [slot]: incoming });
      if (typeof pkt.name === "string" && pkt.name.trim()) appData[slot === "p1" ? "p1Name" : "p2Name"] = pkt.name.trim();
      if (typeof saveAppData === "function") saveAppData(false);
      if (typeof syncPartnerNames === "function") syncPartnerNames(false);
      if (window.Home3D && typeof Home3D.syncVisuals === "function") Home3D.syncVisuals();
    }
  }
  if (window.Home3D && typeof Home3D.receiveAvatarStatus === "function") {
    Home3D.receiveAvatarStatus(slot, pkt.status, pkt.updatedAt);
  }
  return true;
}
window.handleIncomingNetPacket = function (pkt) {
  return handleAvatarNetPacket(pkt);
};
function openTwoPhoneModal() {
  const modal = document.getElementById("twoPhoneModal");
  if (modal) modal.classList.add("open");
}
function sendNetPacket(pkt) { if (NetSync.conn && NetSync.conn.open) try { NetSync.conn.send(pkt); } catch (e) {} }
function broadcastDeckSync() { sendNetPacket({ type: "DECK_SYNC", deck }); }
function clearNetTimeout(name) {
  if (NetSync[name]) {
    clearTimeout(NetSync[name]);
    NetSync[name] = null;
  }
}
function updateNetHudBadges(label, canRetry) {
  const isRelayStatus = label.indexOf("Live (") === 0 || label.indexOf("Partner Online (") === 0;
  const statusLabel = NetSync.wantReconnect && NetSync.code && (!NetSync.conn || !NetSync.conn.open) && isRelayStatus
    ? "Reconnecting to Room " + NetSync.code + " (relay active)..."
    : label;
  const s1 = document.getElementById("netStatusText"); if (s1) s1.textContent = statusLabel;
  const reconnecting = statusLabel.indexOf("Reconnecting") !== -1;
  const s2 = document.getElementById("netSyncBtn"); if (s2) s2.textContent = statusLabel.indexOf("Connected") === 0 ? ("🌐 2-Phone: Live (" + NetSync.code + ")") : reconnecting ? ("🔄 Reconnecting: " + NetSync.code) : statusLabel.indexOf("Room") === 0 ? ("🌐 Hosting: " + NetSync.code) : "🌐 2-Phone: Solo";
  const s3 = document.getElementById("homeNetPill"); if (s3) s3.textContent = statusLabel.indexOf("Connected") === 0 ? ("🟢 Live " + NetSync.code) : reconnecting ? ("🔄 Reconnecting " + NetSync.code) : (statusLabel.indexOf("Room") === 0 ? ("🟡 Host " + NetSync.code) : "🌐 Sync");
  const retryButton = document.getElementById("netRetryBtn");
  if (retryButton) retryButton.style.display = canRetry ? "inline-block" : "none";
}
function reportPeerError(label, error) {
  const detail = error && (error.type || error.message) ? (error.type || error.message) : "unknown error";
  if (NetSync.wantReconnect) {
    updateNetHudBadges("Reconnecting to Room " + NetSync.code + " (" + detail + ")...", true);
    scheduleNetReconnect();
  } else {
    updateNetHudBadges(label + " (" + detail + "). Check your connection and retry.", true);
    if (typeof showToastBanner === "function") showToastBanner("🌐 Sync connection failed", detail);
  }
}
function startPeerOpenTimeout(peer) {
  clearNetTimeout("peerOpenTimer");
  NetSync.peerOpenTimer = setTimeout(() => {
    if (NetSync.peer !== peer || peer.open) return;
    updateNetHudBadges("Reconnecting to Room " + NetSync.code + " — signaling timed out...", true);
    scheduleNetReconnect();
  }, 15000);
}
function startConnectionOpenTimeout(conn) {
  clearNetTimeout("connOpenTimer");
  NetSync.connOpenTimer = setTimeout(() => {
    if (NetSync.conn !== conn || conn.open) return;
    try { conn.close(); } catch (error) {}
    NetSync.conn = null;
    updateNetHudBadges("Reconnecting to Room " + NetSync.code + " — connection timed out...", true);
    scheduleNetReconnect();
  }, 15000);
}
function startNetHeartbeat() {
  if (NetSync.pingTimer) clearInterval(NetSync.pingTimer);
  NetSync.lastPong = Date.now();
  NetSync.pingTimer = setInterval(() => {
    if (NetSync.conn && NetSync.conn.open) {
      sendNetPacket({ type: "PING", ts: Date.now() });
    } else if (NetSync.wantReconnect && NetSync.code && !document.hidden &&
        (NetSync.role !== "host" || !NetSync.peer || NetSync.peer.destroyed || !NetSync.peer.open)) {
      scheduleNetReconnect();
    }
  }, 5000);
}
function scheduleNetReconnect() {
  if (!NetSync.code || !NetSync.wantReconnect || NetSync.reconnectTimer || (NetSync.conn && NetSync.conn.open)) return;
  const delay = Math.min(30000, 1000 * Math.pow(2, NetSync.reconnectAttempt));
  NetSync.reconnectAttempt = Math.min(NetSync.reconnectAttempt + 1, 5);
  updateNetHudBadges("Reconnecting to Room " + NetSync.code + "...", true);
  NetSync.reconnectTimer = setTimeout(() => {
    NetSync.reconnectTimer = null;
    if (!document.hidden) attemptNetReconnect();
  }, delay);
}
function attemptNetReconnect() {
  if (!NetSync.code || !NetSync.wantReconnect) return;
  if (NetSync.conn && NetSync.conn.open) return;
  if (!window.Peer) {
    if (NetSync.loadingPeerJs) return;
    NetSync.loadingPeerJs = true;
    window.ensurePeerJs().then(() => {
      NetSync.loadingPeerJs = false;
      attemptNetReconnect();
    }).catch(error => {
      NetSync.loadingPeerJs = false;
      reportPeerError("PeerJS could not be loaded", error);
    });
    return;
  }
  if (NetSync.role === "guest") {
    try {
      if (!NetSync.peer || NetSync.peer.destroyed || !NetSync.peer.open) {
        if (NetSync.peer) try { NetSync.peer.destroy(); } catch (error) {}
        NetSync.peer = null;
        openGuestPeerWithCode(NetSync.code);
      } else {
        const c = NetSync.peer.connect("afterhours-" + NetSync.code, { reliable: true });
        bindNetConnection(c);
      }
      updateNetHudBadges("Reconnecting to Room " + NetSync.code + "...", true);
    } catch (error) {
      reportPeerError("Could not reconnect to Room " + NetSync.code, error);
    }
  } else if (NetSync.role === "host") {
    if (!NetSync.peer || NetSync.peer.destroyed || !NetSync.peer.open) {
      if (NetSync.peer) try { NetSync.peer.destroy(); } catch (error) {}
      NetSync.peer = null;
      openHostPeerWithCode(NetSync.code);
    }
  }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && NetSync.wantReconnect && NetSync.code) {
    if (!NetSync.conn || !NetSync.conn.open) {
      clearNetTimeout("reconnectTimer");
      attemptNetReconnect();
    }
    else sendNetPacket({ type: "PING", ts: Date.now() });
  }
});
function bindNetConnection(conn) {
  NetSync.conn = conn;
  startConnectionOpenTimeout(conn);
  conn.on("open", () => {
    clearNetTimeout("connOpenTimer");
    clearNetTimeout("reconnectTimer");
    NetSync.reconnectAttempt = 0;
    NetSync.wantReconnect = true;
    NetSync.lastPong = Date.now();
    updateNetHudBadges("Connected (" + NetSync.role.toUpperCase() + " • Room " + NetSync.code + ")", false);
    showToastBanner("🌐 2-Phone Connected!", "Live sync, deck, API keys & chat active in Room " + NetSync.code);
    startNetHeartbeat();
    // Share deck & API keys regardless of host or guest — larger deck wins automatically
    sendNetPacket({ type: "DECK_SYNC", deck });
    sendApiKeysSync();
    if (NetSync.role === "host") sendNetPacket({ type: "APP_DATA", data: appData });
  });
  conn.on("data", pkt => {
    if (!pkt || !pkt.type) return;
    if (pkt.type === "PING") { sendNetPacket({ type: "PONG", ts: pkt.ts || Date.now() }); return; }
    if (pkt.type === "PONG") { NetSync.lastPong = Date.now(); return; }
    if (pkt.type === "APP_DATA" && pkt.data) {
      const localCharacterStudio = appData.characterStudio;
      const localNames = { p1: appData.p1Name, p2: appData.p2Name };
      appData = { ...appData, ...pkt.data };
      appData.p1Name = localNames.p1;
      appData.p2Name = localNames.p2;
      appData.characterStudio = mergeCharacterStudioState(localCharacterStudio, pkt.data.characterStudio, {
        p1: pkt.data.p1Name,
        p2: pkt.data.p2Name
      });
      saveAppData(false);
      hydrateAllUI();
      if (window.Home3D && Home3D.syncVisuals) Home3D.syncVisuals();
      if (typeof renderWeeklyCouponModal === "function" && document.getElementById("weeklyCouponModal")?.classList.contains("open")) renderWeeklyCouponModal();
    }
    if (handleAvatarNetPacket(pkt)) return;
    if (pkt.type === "CHAT" && pkt.payload) {
      const history = getQuickChatHistory();
      history.push(pkt.payload);
      window.chatHistory = history;
      localStorage.setItem("afterHoursChat", JSON.stringify(history));
      renderQuickChatLog();
      if (typeof renderChatMessages === "function") renderChatMessages();
      if (typeof triggerMessageNotification === "function") triggerMessageNotification(pkt.payload.name || "Partner", pkt.payload.text || "", "chat");
    }
    if (pkt.type === "DECK_SYNC" && Array.isArray(pkt.deck)) {
      if (pkt.deck.length > deck.length || pkt.force) {
        deck = pkt.deck;
        localStorage.setItem("romanticDeck3D", JSON.stringify(deck));
        renderCardList(); renderDeckCategoryToggles();
        showToastBanner("🃏 Deck Synced!", "Loaded " + deck.length + " cards from partner phone!");
      } else if (deck.length > pkt.deck.length) {
        sendNetPacket({ type: "DECK_SYNC", deck, force: true });
      }
    }
    if (pkt.type === "API_KEYS_SYNC") {
      let updated = false;
      if (pkt.geminiKey && !(localStorage.getItem("afterHoursGeminiKey") || "").trim()) {
        localStorage.setItem("afterHoursGeminiKey", pkt.geminiKey); updated = true;
      }
      if (pkt.openRouterKey && !(localStorage.getItem("localAiApiKey") || "").trim()) {
        localStorage.setItem("localAiApiKey", pkt.openRouterKey); updated = true;
      }
      if (updated) { updateApiKeyBadges(); showToastBanner("🔑 API Keys Synced", "Ready for AI coach & card generator!"); }
    }
    if (pkt.type === "TABLE_CARD_FLIP" && pkt.card) {
      if (window.Home3D && Home3D.animateCardFlip) Home3D.animateCardFlip(pkt.stackCat || "romantic", pkt.card, false);
    }
    if (pkt.type === "TABLE_DIE_ROLL" && pkt.value) {
      if (window.Home3D && Home3D.rollTableDie) Home3D.rollTableDie(pkt.value, false);
    }
    if (pkt.type === "GAME_RESTART") {
      if (typeof restartActiveBoard === "function") restartActiveBoard(false);
    }
    if (pkt.type === "LIFE_ROUTE_CHOICE" && (pkt.slot === "p1" || pkt.slot === "p2") &&
        Number.isInteger(Number(pkt.lap)) && [5, 12].includes(Number(pkt.tile)) &&
        (pkt.choice === "left" || pkt.choice === "right") && typeof game !== "undefined") {
      if (!game.routeChoices) game.routeChoices = { p1: {}, p2: {} };
      if (!game.routeChoices[pkt.slot]) game.routeChoices[pkt.slot] = {};
      game.routeChoices[pkt.slot][Number(pkt.lap) + ":" + Number(pkt.tile)] = pkt.choice;
    }
    if (pkt.type === "PET_ACTION" && pkt.action) {
      if (window.Home3D && Home3D.triggerPetEffect) Home3D.triggerPetEffect(pkt.action, false);
    }
  });
  conn.on("close", () => {
    clearNetTimeout("connOpenTimer");
    if (NetSync.wantReconnect) scheduleNetReconnect();
    else updateNetHudBadges("Disconnected", false);
  });
  conn.on("error", error => {
    clearNetTimeout("connOpenTimer");
    reportPeerError("Room connection error", error);
  });
}

function getWebRtcIceConfig() {
  return {
    iceServers: [
      { urls: "stun:" + "stun.l." + "google.com" + ":19302" },
      { urls: "stun:" + "stun1.l." + "google.com" + ":19302" },
      {
        urls: "turn:" + "openrelay.metered.ca" + ":80",
        username: "openrelayproject",
        credential: "openrelayproject"
      },
      {
        urls: "turn:" + "openrelay.metered.ca" + ":443",
        username: "openrelayproject",
        credential: "openrelayproject"
      }
    ]
  };
}

function openHostPeerWithCode(code) {
  NetSync.role = "host"; NetSync.code = String(code).trim().toUpperCase(); NetSync.partnerSlot = "partner1";
  persistPeerSession();
  if (window.connectRelayRoom) window.connectRelayRoom(code);
  NetSync.wantReconnect = true;
  const codeDisplay = document.getElementById("hostCodeDisplay");
  if (codeDisplay) codeDisplay.textContent = code;
  updateNetHudBadges("Opening Room " + code + "...");
  try {
    NetSync.peer = new window.Peer("afterhours-" + code, { config: getWebRtcIceConfig() });
  } catch (error) {
    reportPeerError("Could not create Room " + code, error);
    return;
  }
  const peer = NetSync.peer;
  peer.on("open", () => {
    clearNetTimeout("peerOpenTimer");
    updateNetHudBadges("Room " + code + " Open — Enter " + code + " on Phone 2");
    startNetHeartbeat();
  });
  peer.on("connection", conn => bindNetConnection(conn));
  peer.on("error", error => {
    clearNetTimeout("peerOpenTimer");
    reportPeerError("Host signaling error", error);
  });
  startPeerOpenTimeout(peer);
}

function hostTwoPhoneRoom() {
  disconnectTwoPhone();
  const code = Math.random().toString(36).substring(2, 6).toUpperCase();
  NetSync.role = "host";
  NetSync.code = code;
  NetSync.partnerSlot = "partner1";
  NetSync.wantReconnect = true;
  persistPeerSession();
  const codeDisplay = document.getElementById("hostCodeDisplay");
  if (codeDisplay) codeDisplay.textContent = code;
  updateNetHudBadges("Loading PeerJS to open Room " + code + "...");
  window.ensurePeerJs().then(() => {
    openHostPeerWithCode(code);
  }).catch(error => {
    reportPeerError("PeerJS could not be loaded", error);
  });
}

function joinTwoPhoneRoom() {
  const codeInput = document.getElementById("joinCodeInput");
  const code = codeInput ? codeInput.value.trim().toUpperCase() : "";
  if (code.length !== 4) return alert("Enter the 4-letter Room Code shown on Phone 1.");
  disconnectTwoPhone();
  NetSync.role = "guest"; NetSync.code = code; NetSync.partnerSlot = "partner2"; NetSync.wantReconnect = true;
  persistPeerSession();
  if (window.connectRelayRoom) window.connectRelayRoom(code);
  updateNetHudBadges("Loading PeerJS to join Room " + code + "...");
  window.ensurePeerJs().then(() => {
    openGuestPeerWithCode(code);
  }).catch(error => {
    reportPeerError("PeerJS could not be loaded", error);
  });
}
function openGuestPeerWithCode(code) {
  NetSync.role = "guest";
  NetSync.code = String(code).trim().toUpperCase();
  NetSync.partnerSlot = "partner2";
  persistPeerSession();
  NetSync.wantReconnect = true;
  updateNetHudBadges("Connecting to Room " + code + "...");
  try {
    NetSync.peer = new window.Peer({ config: getWebRtcIceConfig() });
  } catch (error) {
    reportPeerError("Could not connect to Room " + code, error);
    return;
  }
  const peer = NetSync.peer;
  peer.on("open", () => {
    clearNetTimeout("peerOpenTimer");
    try {
      bindNetConnection(peer.connect("afterhours-" + code, { reliable: true }));
    } catch (error) {
      reportPeerError("Could not open Room " + code, error);
    }
  });
  peer.on("error", error => {
    clearNetTimeout("peerOpenTimer");
    reportPeerError("Join signaling error", error);
  });
  startPeerOpenTimeout(peer);
}
function retryTwoPhoneConnection() {
  const role = NetSync.role;
  const code = NetSync.code;
  if (!code || (role !== "host" && role !== "guest")) {
    updateNetHudBadges("Start or join a room before retrying.", false);
    return;
  }
  clearNetTimeout("peerOpenTimer");
  clearNetTimeout("connOpenTimer");
  clearNetTimeout("reconnectTimer");
  if (NetSync.conn) try { NetSync.conn.close(); } catch (error) {}
  NetSync.conn = null;
  if (NetSync.peer) try { NetSync.peer.destroy(); } catch (error) {}
  NetSync.peer = null;
  NetSync.wantReconnect = true;
  NetSync.reconnectAttempt = 0;
  persistPeerSession();
  updateNetHudBadges("Retrying Room " + code + "...");
  window.ensurePeerJs().then(() => {
    if (role === "host") openHostPeerWithCode(code);
    else openGuestPeerWithCode(code);
  }).catch(error => {
    reportPeerError("PeerJS could not be loaded", error);
  });
}
function disconnectTwoPhone() {
  NetSync.wantReconnect = false;
  clearNetTimeout("peerOpenTimer");
  clearNetTimeout("connOpenTimer");
  clearNetTimeout("reconnectTimer");
  if (NetSync.pingTimer) { clearInterval(NetSync.pingTimer); NetSync.pingTimer = null; }
  if (NetSync.conn) try { NetSync.conn.close(); } catch (e) {}
  NetSync.conn = null;
  if (NetSync.peer) try { NetSync.peer.destroy(); } catch (e) {}
  NetSync.peer = null; NetSync.role = "solo"; NetSync.code = ""; NetSync.partnerSlot = "partner1"; NetSync.reconnectAttempt = 0;
  clearPersistedPeerSession();
  if (window.RelaySync) {
    window.RelaySync.roomCode = "";
    if (window.RelaySync.client) {
      try { window.RelaySync.client.end(true); } catch (error) {}
      window.RelaySync.client = null;
      window.RelaySync.connected = false;
      window.RelaySync.connecting = false;
    }
  }
  updateNetHudBadges("Disconnected", false);
}

function restoreSavedPeerSession() {
  const saved = getPersistedPeerSession();
  if (!saved) return;
  NetSync.role = saved.role;
  NetSync.code = saved.code;
  NetSync.partnerSlot = saved.partnerSlot;
  NetSync.wantReconnect = true;
  updateNetHudBadges("Reconnecting to Room " + saved.code + "...", true);
  window.ensurePeerJs().then(() => {
    if (!NetSync.wantReconnect || NetSync.code !== saved.code) return;
    if (NetSync.role === "host") openHostPeerWithCode(saved.code);
    else openGuestPeerWithCode(saved.code);
  }).catch(error => {
    reportPeerError("PeerJS could not be loaded", error);
  });
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", restoreSavedPeerSession);
else setTimeout(restoreSavedPeerSession, 0);

/* =========================================================
   13. 9-CATEGORY DECK ENGINE, LOCAL/CLOUD AI BATCH GENERATOR
       & STANDALONE COMPANION CARD DRAW
   ========================================================= */
const ALL_DECK_CATEGORIES = [
  { id: "connection", label: "💞 Connection" }, { id: "flirty", label: "😉 Flirty" }, { id: "foreplay", label: "🔥 Foreplay" },
  { id: "erotic", label: "💋 Erotic" }, { id: "xxx", label: "🔞 XXX (Custom)" }, { id: "roleplay", label: "🎭 Roleplay" },
  { id: "bdsm", label: "⛓️ BDSM" }, { id: "drinking", label: "🥂 Drinking" }, { id: "smoking", label: "💨 Smoking" }
];

let deck = JSON.parse(localStorage.getItem("romanticDeck3D")) || [
  { id: 101, zone: 1, cat: "connection", reveal: "self", title: "Deep Appreciation", prompt: "Share one specific moment from this past week when your partner made you feel truly loved." },
  { id: 102, zone: 1, cat: "flirty", reveal: "self", title: "Slow Eye Contact", prompt: "Hold uninterrupted eye contact for 45 seconds without speaking, then whisper what you're thinking." },
  { id: 103, zone: 2, cat: "foreplay", reveal: "pass", title: "Two-Minute Neck Kiss", prompt: "Set the 2-minute timer and focus slow, unhurried kisses strictly on your partner's neck and collarbone." },
  { id: 104, zone: 2, cat: "roleplay", reveal: "pass", title: "Hotel Bar Strangers", prompt: "For the next 3 minutes, introduce yourselves as strangers meeting at a hotel lounge for the first time." },
  { id: 105, zone: 3, cat: "bdsm", reveal: "pass", title: "Sensory Blindfold", prompt: "Blindfold your partner for 2 minutes while guiding their hands or teasing gently with feather-light touch." },
  { id: 106, zone: 1, cat: "drinking", reveal: "self", title: "Cheers & Confess", prompt: "Take a sip of your drink—or take two sips if you can't name your partner's favorite date memory!" },
  { id: 107, zone: 1, cat: "smoking", reveal: "self", title: "Pass & Vibe Check", prompt: "Take a slow hit/puff together, relax your shoulders, and share one thing on your bucket list." }
];
let usedCardIdsThisSession = [];

function toggleDeckCategory(catId, isChecked) {
  if (isChecked) { if (!appData.enabledDeckCats.includes(catId)) appData.enabledDeckCats.push(catId); }
  else appData.enabledDeckCats = appData.enabledDeckCats.filter(c => c !== catId);
  saveAppData();
}
function applyDeckPreset(presetName) {
  const presets = { cozy: ["connection", "flirty"], party: ["connection", "flirty", "drinking", "smoking"], spicy: ["flirty", "foreplay", "erotic", "roleplay", "bdsm"], all: ALL_DECK_CATEGORIES.map(c => c.id) };
  appData.enabledDeckCats = presets[presetName] || presets.all;
  renderDeckCategoryToggles(); saveAppData(); showToastBanner("🃏 Preset Applied", "Updated active card stacks!");
}
function renderDeckCategoryToggles() {
  if (!Array.isArray(appData.enabledDeckCats)) appData.enabledDeckCats = ALL_DECK_CATEGORIES.map(c => c.id);
  const box = document.getElementById("activeCategoryCheckboxes"); if (!box) return;
  box.innerHTML = ALL_DECK_CATEGORIES.map(c => {
    const checked = appData.enabledDeckCats.includes(c.id);
    const count = deck.filter(d => String(d.cat || "").toLowerCase() === c.id).length;
    return '<label style="background:#140811;border:1px solid ' + (checked ? 'var(--gold)' : 'var(--border)') + ';padding:5px 9px;border-radius:999px;font-size:0.75rem;cursor:pointer;display:inline-flex;align-items:center;gap:5px;">' +
      '<input type="checkbox" ' + (checked ? 'checked' : '') + ' onchange="toggleDeckCategory(\'' + c.id + '\', this.checked);renderDeckCategoryToggles();" style="accent-color:var(--gold);" />' +
      '<span>' + c.label + ' <small style="color:var(--muted);">(' + count + ')</small></span></label>';
  }).join("");
}
function drawFilteredCard(preferredZone = null) {
  const activeCats = appData.enabledDeckCats.length ? appData.enabledDeckCats : ALL_DECK_CATEGORIES.map(c => c.id);
  let pool = deck.filter(c => activeCats.includes((c.cat || "connection").toLowerCase()));
  if (!pool.length) pool = deck;
  if (preferredZone) { const zm = pool.filter(c => Number(c.zone) === Number(preferredZone)); if (zm.length) pool = zm; }
  let unplayed = pool.filter(c => !usedCardIdsThisSession.includes(c.id));
  if (!unplayed.length) { usedCardIdsThisSession = []; unplayed = pool; }
  const chosen = unplayed[Math.floor(Math.random() * unplayed.length)];
  usedCardIdsThisSession.push(chosen.id);
  return chosen;
}

function drawStandaloneCompanionCard() {
  const targetStack = document.getElementById("standaloneStackSelect")?.value || "all";
  if (targetStack === "all") {
    const c = drawFilteredCard(null); if (!c) return alert("Add some cards first!");
    openCardPresentationModal(c, true); return;
  }
  const stackPool = deck.filter(d => (d.cat || "").toLowerCase() === targetStack);
  if (!stackPool.length) return alert("No cards in " + targetStack.toUpperCase() + " yet! Click '➕ Add / Import Cards'.");
  let unplayed = stackPool.filter(c => !usedCardIdsThisSession.includes(c.id));
  if (!unplayed.length) { usedCardIdsThisSession = usedCardIdsThisSession.filter(id => !stackPool.some(s => s.id === id)); unplayed = stackPool; }
  const chosen = unplayed[Math.floor(Math.random() * unplayed.length)];
  usedCardIdsThisSession.push(chosen.id);
  openCardPresentationModal(chosen, true);
}

function openCardPresentationModal(cardObj, isStandaloneMode) {
  const modal = document.getElementById("cardModal"), passGate = document.getElementById("passGate"), content = document.getElementById("cardContent");
  modal.classList.add("open");
  const catInfo = ALL_DECK_CATEGORIES.find(x => x.id === (cardObj.cat || "").toLowerCase());
  document.getElementById("cardBadges").innerHTML = '<span class="badge badge-z' + (cardObj.zone || 1) + '">Zone ' + (cardObj.zone || 1) + '</span> <span class="badge" style="background:#2b1525;border:1px solid var(--gold);color:var(--gold);">' + (catInfo ? catInfo.label : cardObj.cat) + '</span>';
  document.getElementById("cardTitle").textContent = cardObj.title;
  document.getElementById("cardPrompt").textContent = cardObj.prompt;
  if (cardObj.reveal === "pass") { passGate.style.display = "block"; content.style.display = "none"; document.getElementById("passTargetTitle").textContent = "Pass Device to " + (game.turn === "p1" ? appData.p2Name : appData.p1Name); }
  else { passGate.style.display = "none"; content.style.display = "block"; }
  document.getElementById("cardModalActions").innerHTML = isStandaloneMode
    ? '<button class="btn btn-gold" onclick="drawStandaloneCompanionCard()">🎴 Draw Next Card</button><button class="btn btn-secondary" onclick="document.getElementById(\'cardModal\').classList.remove(\'open\')">Close</button>'
    : '<button class="btn" onclick="document.getElementById(\'cardModal\').classList.remove(\'open\');game.turn=game.turn===\'p1\'?\'p2\':\'p1\';document.getElementById(\'turnIndicator\').textContent=\'Turn: \'+game[game.turn].name;">Done</button>';
}
function revealSecretCard() { document.getElementById("passGate").style.display = "none"; document.getElementById("cardContent").style.display = "block"; }

let deckManagerFilterCat = "all", deckManagerFilterZone = "all", deckManagerSearchQuery = "";
function openDeckManager() {
  const modal = document.querySelector("#deckModal .modal"), container = document.getElementById("cardsListContainer");
  if (modal && !modal.querySelector("#localAiGenPanel")) {
    const savedUrl = localStorage.getItem("localAiEndpoint") || "http://localhost:1234/v1/chat/completions";
    const savedMod = localStorage.getItem("localAiModelName") || "local-model";
    const savedKey = localStorage.getItem("localAiApiKey") || "";
    const panel = document.createElement("div");
    panel.id = "localAiGenPanel";
    panel.style.cssText = "background:#140811; border:1px solid #38bdf8; border-radius:10px; padding:10px; margin-top:10px;";
    panel.innerHTML =
      '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;"><strong style="font-size:0.8rem; color:#7dd3fc;">🤖 AI Card Batch Generator (Local or Cloud API)</strong>' +
      '<select onchange="applyAiEndpointPreset(this.value)" style="width:auto; padding:3px 7px; font-size:0.74rem; color:var(--gold); font-weight:700;"><option value="lmstudio">Preset: LM Studio (Local)</option><option value="ollama">Preset: Ollama (Local)</option><option value="openrouter">Preset: OpenRouter (Cloud)</option><option value="groq">Preset: Groq (Cloud)</option><option value="huggingface">Preset: Hugging Face Router (Cloud)</option></select></div>' +
      '<div style="display:grid; grid-template-columns:1fr auto; gap:6px; margin-top:6px;"><input type="text" id="localAiUrlInput" value="' + escapeHtml(savedUrl) + '" /><select id="localAiBatchCount" style="width:auto;"><option value="10">10 Cards</option><option value="15" selected>15 Cards</option><option value="25">25 Cards</option></select></div>' +
      '<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:6px;"><input type="text" id="localAiModelInput" value="' + escapeHtml(savedMod) + '" placeholder="Model ID" /><div style="display:flex;align-items:center;gap:4px;"><span id="orKeyBadge" class="api-active-badge" style="display:none;" onclick="toggleApiKeyEdit(\'openrouter\', true)">🔑 Key: Active • Edit</span><input type="password" id="localAiKeyInput" value="' + escapeHtml(savedKey) + '" placeholder="API Key (Optional Local)" onchange="localStorage.setItem(\'localAiApiKey\',this.value.trim());updateApiKeyBadges();sendApiKeysSync();" /></div></div>' +
      '<button class="btn btn-gold" id="localAiGenBtn" style="width:100%; margin-top:6px;" onclick="generateCardsFromLocalAI()">🤖 Generate Card Batch</button>';
    modal.insertBefore(panel, container);

    const bulkBox = document.createElement("div");
    bulkBox.style.cssText = "margin-top:10px;padding-top:10px;border-top:1px solid var(--border);";
    bulkBox.innerHTML = '<strong style="font-size:0.8rem;color:var(--gold);">📥 Bulk Paste Cards (Supports: category | zone | Title | Prompt  OR  Title | Prompt):</strong>' +
      '<textarea id="bulkCardLines" rows="3" placeholder="foreplay | 1 | Silk Blindfold | Gently tie a soft silk scarf..." style="margin:6px 0;"></textarea>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;"><button class="btn btn-gold" style="flex:1;" onclick="importBulkCustomCards()">Import All Lines</button><button class="btn btn-secondary" onclick="exportDeckToJsonFile()">💾 Export .json</button><label class="btn btn-secondary" style="cursor:pointer;">📂 Import .json<input type="file" accept=".json" style="display:none;" onchange="importDeckFromJsonFile(this)" /></label></div>';
    modal.insertBefore(bulkBox, container);

    const searchBar = document.createElement("div");
    searchBar.style.cssText = "display:grid; grid-template-columns:1fr auto auto; gap:6px; margin-top:10px; padding-top:10px; border-top:1px solid var(--border);";
    searchBar.innerHTML = '<input type="text" placeholder="🔍 Search titles or prompts..." oninput="deckManagerSearchQuery=this.value.toLowerCase();renderCardList();" />' +
      '<select onchange="deckManagerFilterCat=this.value;renderCardList();" style="width:auto;"><option value="all">All Categories</option>' + ALL_DECK_CATEGORIES.map(c => '<option value="' + c.id + '">' + c.label + '</option>').join("") + '</select>' +
      '<select onchange="deckManagerFilterZone=this.value;renderCardList();" style="width:auto;"><option value="all">All Zones</option><option value="1">Zone 1</option><option value="2">Zone 2</option><option value="3">Zone 3</option></select>';
    modal.insertBefore(searchBar, container);
  }
  renderCardList();
  updateApiKeyBadges();
  document.getElementById("deckModal").classList.add("open");
}

