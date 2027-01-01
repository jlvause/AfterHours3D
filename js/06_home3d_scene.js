var Engine3D = window.Engine3D = window.Engine3D || {};

function addSingleCard() {
  const title = document.getElementById("newTitle").value.trim(), prompt = document.getElementById("newPrompt").value.trim();
  if (!title || !prompt) return;
  deck.push({ id: Date.now(), zone: Number(document.getElementById("newZone").value), cat: document.getElementById("newCat").value, reveal: document.getElementById("newReveal").value, title, prompt });
  localStorage.setItem("romanticDeck3D", JSON.stringify(deck));
  broadcastDeckSync();
  document.getElementById("newTitle").value = ""; document.getElementById("newPrompt").value = "";
  renderCardList(); renderDeckCategoryToggles();
}

function importBulkCustomCards() {
  const raw = document.getElementById("bulkCardLines").value.trim();
  const fallbackCat = document.getElementById("newCat").value, fallbackZone = Number(document.getElementById("newZone").value), fallbackReveal = document.getElementById("newReveal").value;
  if (!raw) return alert("Paste card lines first!");
  const validCats = ALL_DECK_CATEGORIES.map(c => c.id);
  let added = 0;
  raw.split("\n").forEach(line => {
    const clean = line.trim(); if (!clean) return;
    const parts = clean.split("|").map(p => p.trim());
    let cat = fallbackCat, zone = fallbackZone, title = "Custom Card", prompt = clean;
    if (parts.length >= 4 && validCats.includes(parts[0].toLowerCase())) { cat = parts[0].toLowerCase(); zone = [1, 2, 3].includes(Number(parts[1])) ? Number(parts[1]) : fallbackZone; title = parts[2] || "Custom Card"; prompt = parts.slice(3).join(" | "); }
    else if (parts.length === 3 && validCats.includes(parts[0].toLowerCase())) { cat = parts[0].toLowerCase(); title = parts[1] || "Custom Card"; prompt = parts[2]; }
    else if (parts.length === 2) { title = parts[0] || "Custom Card"; prompt = parts[1]; }
    if (prompt) { deck.push({ id: Date.now() + Math.random(), zone, cat, reveal: fallbackReveal, title, prompt }); added++; }
  });
  localStorage.setItem("romanticDeck3D", JSON.stringify(deck));
  broadcastDeckSync();
  document.getElementById("bulkCardLines").value = "";
  renderCardList(); renderDeckCategoryToggles();
  showToastBanner("🃏 Imported " + added + " Cards!", "Auto-sorted by category & zone!");
}

function exportDeckToJsonFile() {
  const blob = new Blob([JSON.stringify(deck, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = "AfterHours_Custom_Deck.json"; a.click(); URL.revokeObjectURL(url);
}
function importDeckFromJsonFile(fileInput) {
  const file = fileInput.files[0]; if (!file) return;
  const r = new FileReader();
  r.onload = e => {
    try {
      const imp = JSON.parse(e.target.result);
      let added = 0;
      imp.forEach(it => { if (it.title && it.prompt) { deck.push({ id: Date.now() + Math.random(), zone: Number(it.zone) || 1, cat: (it.cat || "connection").toLowerCase(), reveal: it.reveal || "self", title: String(it.title), prompt: String(it.prompt) }); added++; } });
      localStorage.setItem("romanticDeck3D", JSON.stringify(deck));
      renderCardList(); renderDeckCategoryToggles();
      showToastBanner("📥 Deck Restored!", "Imported " + added + " cards!");
    } catch (err) { alert("Invalid JSON file."); }
    fileInput.value = "";
  };
  r.readAsText(file);
}

function applyAiEndpointPreset(preset) {
  const u = document.getElementById("localAiUrlInput"), m = document.getElementById("localAiModelInput");
  if (preset === "lmstudio") { u.value = "http://localhost:1234/v1/chat/completions"; m.value = "local-model"; }
  else if (preset === "ollama") { u.value = "http://localhost:11434/v1/chat/completions"; m.value = "dolphin-llama3"; }
  else if (preset === "openrouter") { u.value = "https://" + "openrouter.ai" + "/api/v1/chat/completions"; m.value = "openrouter/free"; }
else if (preset === "groq") { u.value = "https://" + "groq.com" + "/openai/v1/chat/completions"; m.value = "llama-3.1-8b-instant"; }
else if (preset === "huggingface") { u.value = "https://" + "router.huggingface.co" + "/v1/chat/completions"; m.value = "NousResearch/Hermes-3-Llama-3.1-8B"; }
}

async function generateCardsFromLocalAI() {
  const endpoint = document.getElementById("localAiUrlInput").value.trim(), modelName = document.getElementById("localAiModelInput").value.trim() || "local-model";
  const apiKey = document.getElementById("localAiKeyInput").value.trim(), count = Number(document.getElementById("localAiBatchCount").value) || 15;
  const cat = document.getElementById("newCat").value, zone = Number(document.getElementById("newZone").value), reveal = document.getElementById("newReveal").value;
  const btn = document.getElementById("localAiGenBtn");
  localStorage.setItem("localAiEndpoint", endpoint); localStorage.setItem("localAiModelName", modelName); localStorage.setItem("localAiApiKey", apiKey);
  updateApiKeyBadges(); sendApiKeysSync();
  btn.disabled = true; btn.textContent = "Generating " + count + " cards...";
  const headers = { "Content-Type": "application/json" }; if (apiKey) headers["Authorization"] = "Bearer " + apiKey;
  try {
    const res = await fetch(endpoint, {
      method: "POST", headers,
      body: JSON.stringify({
        model: modelName,
        messages: [
          { role: "system", content: "Output ONLY pipe-separated lines: Title | Prompt" },
          { role: "user", content: "Generate " + count + " couples tabletop game cards for category '" + cat + "' at intensity " + zone + "/3. Format strictly as: Title | Prompt with NO numbers or extra text." }
        ],
        temperature: 0.85
      })
    });
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(data.error?.message || JSON.stringify(data.error) || ("HTTP " + res.status));
    const msg = (data.choices && data.choices.at(0) && data.choices.at(0).message) ? data.choices.at(0).message : {};
    const rawText = String(msg.content || msg.reasoning || "");
    if (!rawText) throw new Error("Empty model reply: " + JSON.stringify(data).slice(0, 140));
    let added = 0;
    rawText.split("\n").forEach(line => {
      const clean = String(line || "").replace(/^[\d\.\-\*\s]+/, "").trim();
      if (!clean || clean.indexOf("|") === -1) return;
      const parts = clean.split("|");
      const cardTitle = (parts.at(0) || "").trim();
      const cardPrompt = parts.slice(1).join("|").trim();
      if (cardTitle && cardPrompt) {
        deck.push({ id: Date.now() + Math.random(), zone, cat, reveal, title: cardTitle, prompt: cardPrompt });
        added++;
      }
    });
    localStorage.setItem("romanticDeck3D", JSON.stringify(deck));
    renderCardList(); renderDeckCategoryToggles();
    showToastBanner("🤖 Generated " + added + " Cards!", "Added to " + cat.toUpperCase() + "!");
  } catch (err) { alert("Generator error: " + err.message); }
  btn.disabled = false; btn.textContent = "🤖 Generate Card Batch";
}

function renderCardList() {
  document.getElementById("deckCount").textContent = deck.length;
  if (document.getElementById("modalDeckCount")) document.getElementById("modalDeckCount").textContent = deck.length;
  const container = document.getElementById("cardsListContainer"); if (!container) return;
  const q = String(deckManagerSearchQuery || "").toLowerCase();
  const filtered = deck.slice().reverse().filter(c => {
    const cCat = String(c.cat || "").toLowerCase();
    const cTitle = String(c.title || "").toLowerCase();
    const cPrompt = String(c.prompt || "").toLowerCase();
    return (deckManagerFilterCat === "all" || cCat === deckManagerFilterCat) &&
           (deckManagerFilterZone === "all" || String(c.zone) === deckManagerFilterZone) &&
           (!q || cTitle.indexOf(q) !== -1 || cPrompt.indexOf(q) !== -1);
  });
  container.innerHTML = '<div style="font-size:0.74rem;color:var(--muted);margin-bottom:6px;">Showing ' + Math.min(100, filtered.length) + ' of ' + filtered.length + ' matching card(s)</div>' +
    filtered.slice(0, 100).map(c => '<div class="list-row"><div style="flex:1;"><span class="badge badge-z' + (c.zone || 1) + '">Z' + (c.zone || 1) + '</span> <span class="badge" style="background:#2b1525;color:var(--gold);">' + escapeHtml(String(c.cat || "").toUpperCase()) + '</span> <strong>' + escapeHtml(String(c.title || "")) + '</strong><div style="font-size:0.78rem;color:var(--muted);margin-top:3px;">' + escapeHtml(String(c.prompt || "")) + '</div></div><button class="btn btn-danger" style="padding:3px 7px;" onclick="deck=deck.filter(x=>x.id!==' + c.id + ');localStorage.setItem(\'romanticDeck3D\',JSON.stringify(deck));broadcastDeckSync();renderCardList();renderDeckCategoryToggles();">✕</button></div>').join("");
} 
/* =========================================================
   14. 3D WEBGL / 2D FALLBACK GAME BOARD ENGINE & AUDIO
   ========================================================= */
let soundOn = true, audioCtx = null, timerInt = null;
function toggleSound() { soundOn = !soundOn; document.getElementById("soundBtn").textContent = soundOn ? "🔊 ON" : "🔇 OFF"; }
function playTone(f, d = 0.14) { if (!soundOn) return; try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.05, audioCtx.currentTime); o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + d); } catch (e) {} }
function playV8EngineRev() { if (!soundOn) return; try { if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)(); const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(58, audioCtx.currentTime); o.frequency.exponentialRampToValueAtTime(145, audioCtx.currentTime + 0.22); g.gain.setValueAtTime(0.08, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45); o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.48); } catch (e) {} }
function startTimer(sec) { stopTimer(); let r = sec; const tick = () => { document.getElementById("timerDisplay").textContent = String(Math.floor(r / 60)).padStart(2, "0") + ":" + String(r % 60).padStart(2, "0"); if (r-- <= 0) { stopTimer(); playTone(880, 0.3); } }; tick(); timerInt = setInterval(tick, 1000); }
function stopTimer() { if (timerInt) clearInterval(timerInt); }

let game = { mode: null, turn: "p1", p1: { name: "Partner 1", pos: 0, sparks: 30 }, p2: { name: "Partner 2", pos: 0, sparks: 30 }, wheelAngle: 0, routeChoices: { p1: {}, p2: {} } };
let frozenTurns = { p1: 0, p2: 0 }, activeOverdrive = { p1: false, p2: false }, activeGhostTurns = { p1: 0, p2: 0 }, fleetSmokeActive = { p1: false, p2: false };
let activeWager = { type: "none", label: "Just for Fun (No Stakes)" };

function setGameWager() { const val = document.getElementById("wagerSelect").value, labels = { none: "Just for Fun (No Stakes)", coins50: "🪙 50 Love Coin Trophy Pot", massage: "💆 Winner Gets a 15-Min Back Massage", dishes: "🍽️ Winner Skips Tonight's Dishes" }; activeWager = { type: val, label: labels[val] || labels.none }; document.getElementById("activeWagerLabel").textContent = activeWager.label; showToastBanner("🏆 Trophy Pot Set!", activeWager.label); }
function claimGameWagerWinner() { if (activeWager.type === "none") return alert("Pick a wager in the dropdown first!"); const wk = confirm("Click OK if " + appData.p1Name + " won, or Cancel if " + appData.p2Name + " won.") ? "p1" : "p2", wn = wk === "p1" ? appData.p1Name : appData.p2Name; if (activeWager.type === "coins50") awardCoins(50, wn + " won the 50 Love Coin Trophy Pot!"); else { appData.wallet.unshift({ uid: Date.now(), owner: wk, tier: "Sweet", title: activeWager.label, desc: "Won in 3D Date Night Trophy Pot!", redeemed: false }); saveAppData(); renderRewardsShop(); showToastBanner("🏅 Prize Added!", wn + " received the trophy voucher!"); } activeWager = { type: "none", label: "Just for Fun (No Stakes)" }; document.getElementById("activeWagerLabel").textContent = activeWager.label; }

function honkPlayerHorn(pkOverride) { const pk = pkOverride || game.turn || "p1"; if (appData.carMods?.[pk]?.horn === "stadium") { playTone(440, 0.14); setTimeout(() => playTone(554, 0.14), 110); setTimeout(() => playTone(659, 0.28), 220); } else { playTone(390, 0.12); setTimeout(() => playTone(490, 0.22), 120); } if (Engine3D.carMeshes?.[pk]) Engine3D.carMeshes[pk].position.y += 0.28; appData.stats.horns = (appData.stats.horns || 0) + 1; evaluateAll204Trophies(); }
function useNitroBoostOnTurn() { const pk = game.turn || "p1", mods = appData.carMods?.[pk]; if (!mods || (mods.nitroCharges || 0) <= 0) return alert("No Nitro charges left! Grab a 3-pack in the Love Coin Store."); mods.nitroCharges--; game[pk].pos += 2; appData.stats.nitroUses = (appData.stats.nitroUses || 0) + 1; saveAppData(); playTone(920, 0.25); document.getElementById("spinResult").textContent = "🔥 NITRO BOOST! +2 Spaces"; updateNitroHudBadge(); }
function updateNitroHudBadge() { const btn = document.getElementById("hudNitroBtn"); if (btn) btn.textContent = "🔥 Nitro (" + (appData.carMods?.[game.turn || "p1"]?.nitroCharges || 0) + ")"; }
function triggerHydraulicWheelie() { const pk = game.turn || "p1"; if (!appData.carMods?.[pk]?.hydraulics) return alert("Unlock the 🕺 Hydraulic Lowrider & Wheelie Kit in the Store first!"); Engine3D.wheelieTimer[pk] = 55; playTone(180, 0.14); setTimeout(() => playTone(260, 0.18), 110); }
function useGrapplingWinch() { const pk = game.turn || "p1", other = pk === "p1" ? "p2" : "p1"; if (!appData.carMods?.[pk]?.winch) return alert("Unlock the 🪝 Grappling Tow Winch in the Store first!"); if (game[other].pos - game[pk].pos < 3) return alert("Fire the Winch whenever your partner is 3+ spaces ahead!"); game[pk].pos = game[other].pos; saveAppData(); playTone(760, 0.22); document.getElementById("spinResult").textContent = "🪝 WINCHED! Caught up!"; }
function useEmpFreezeRay() { const pk = game.turn || "p1", target = pk === "p1" ? "p2" : "p1"; if (!appData.carMods?.[pk]?.emp) return alert("Unlock the ❄️ EMP Freeze Ray Bumper in the Store first!"); if (appData.carMods?.[target]?.shield) return showToastBanner("🛡️ Blocked by Radar Shield!", game[target].name + "'s dome deflected the EMP!"); frozenTurns[target] = 1; playTone(290, 0.35); showToastBanner("❄️ EMP Freeze Hit!", game[target].name + " is frozen in ice for 1 turn!"); if (Engine3D.init) Engine3D.init(); }
function triggerCarPowerUp() { const pk = game.turn || "p1", sys = appData.carPowerSystem?.[pk]; if (!sys || !sys.equippedPowerUps?.length) return alert("Equip a Power-Up in the Store first!"); if ((sys.charges || 0) <= 0) return alert("Out of charges!"); sys.charges--; const activeId = sys.equippedPowerUps[0]; if (activeId === "overdrive") { activeOverdrive[pk] = true; showToastBanner("🚀 Overdrive Armed!", "Next roll moves 2x spaces!"); } else if (activeId === "vacuum") { awardCoins(5, "Coin Vacuum Pulse!"); } else if (activeId === "ghost") { activeGhostTurns[pk] = 2; frozenTurns[pk] = 0; showToastBanner("👻 Ghost Phase Active!", "Immune to hazards for 2 turns!"); } else if (activeId === "reroll") { showToastBanner("🔄 Lucky Re-Roll!", "Spinning again!"); handlePrimaryAction(); } saveAppData(); updatePowerUpHudButton(); }
function updatePowerUpHudButton() { const btn = document.getElementById("hudPowerUpBtn"), sys = appData.carPowerSystem?.[game.turn || "p1"]; if (btn && sys) btn.textContent = "⚡ Power-Up (" + (sys.charges || 0) + ")"; }

function triggerBoardSpecificSkill() {
  const pk = game.turn || "p1", bMods = appData.boardTokenMods?.[pk] || {}, mode = game.mode || "life";
  if (mode === "battleship") {
    if (bMods.fleetSonar) { playTone(980, 0.25); const sector = ["North-West", "North-East", "South-West", "South-East"][Math.floor(Math.random() * 4)]; return showToastBanner("📡 Heartbeat Sonar Ping!", "Radar detected partner's yacht wake in the " + sector + " quadrant!"); }
    if (bMods.fleetSmoke) { fleetSmokeActive[pk] = true; playTone(540, 0.2); return showToastBanner("🌫️ Champagne Smoke Screen!", "Your fleet is cloaked—your partner's next strike is deflected!"); }
    return alert("Unlock 📡 Heartbeat Sonar Ping or 🌫️ Champagne Smoke Screen in the Love Coin Store first!");
  }
  if (mode === "monopoly") { if (!bMods.estatesGoldenDeed) return alert("Unlock 📜 Golden VIP Deed in the Store first!"); game[pk].sparks += 15; return awardCoins(5, "Golden VIP Deed Dividend (+15 Sparks & +5 Love Coins)!"); }
  if (mode === "clue") { if (!bMods.manorSecretPassage) return alert("Unlock 🕯️ Secret Fireplace Passage in the Store first!"); game[pk].pos += 4; playTone(720, 0.22); return showToastBanner("🕯️ Secret Passage!", "Slipped behind the bookcase (+4 spaces)!"); }
  if (mode === "chutes") { if (!bMods.slidesWings) return alert("Unlock 🪽 Anti-Slide Angel Wings in the Store first!"); game[pk].pos += 3; playTone(860, 0.22); return showToastBanner("🪽 Cupid Wings!", "Flew +3 rungs higher up the board!"); }
  if (mode === "candyland") { if (!bMods.trailSugarRush) return alert("Unlock 🍬 Sweet Sugar Rush Boost in the Store first!"); game[pk].pos += 3; playTone(880, 0.22); return showToastBanner("🍬 Sugar Rush!", "Dashed +3 spaces along the Velvet Trail!"); }
  honkPlayerHorn(pk); if (Engine3D.spawnTrailBurst) Engine3D.spawnTrailBurst(pk, "hearts");
}

function canCrossWeatherHazard(pk) {
  if (activeGhostTurns[pk] > 0) return { ok: true };
  const w = WEATHER_CATALOG.find(x => x.id === (appData.weatherState?.active || "clear"));
  if (!w || !w.hazard) return { ok: true };
  const m = appData.carMods?.[pk] || {};
  return (m.booster || m.wheels === "monster" || m.wheels === "mega_mudder" || m.bajaTruck || m.hoverSkirt || m.shield) ? { ok: true } : { ok: false, reason: "⚠️ Shortcut Blocked by " + w.name + "! Equip Monster Tires, Baja Truck, Hover Skirt, or Booster!" };
}

function showHome3DHub(show) {
  const hub = document.getElementById("home3DHub");
  if (!hub) return;
  const isVisible = show !== false;
  hub.classList.toggle("hidden", !isVisible);
  hub.setAttribute("aria-hidden", String(!isVisible));
  if (window.Home3D) {
    window.Home3D.paused = !isVisible;
    if (isVisible) window.Home3D.resize();
  }
}

window.showHome3DHub = showHome3DHub;

function restartActiveBoard(syncPeer = true) {
  game.turn = "p1";
  game.p1.pos = 0; game.p2.pos = 0;
  game.p1.sparks = 30; game.p2.sparks = 30;
  game.wheelAngle = 0;
  frozenTurns = { p1: 0, p2: 0 };
  activeOverdrive = { p1: false, p2: false };
  activeGhostTurns = { p1: 0, p2: 0 };
  fleetSmokeActive = { p1: false, p2: false };
  game.routeChoices = { p1: {}, p2: {} };
  const sr = document.getElementById("spinResult"); if (sr) sr.textContent = "Ready (Reset!)";
  const ti = document.getElementById("turnIndicator"); if (ti) ti.textContent = "Turn: " + (appData.p1Name || "Partner 1");
  if (syncPeer) sendNetPacket({ type: "GAME_RESTART" });
  saveAppData(false);
  if (game.mode) Engine3D.init();
  showToastBanner("🔄 Board Restarted", "Both players returned to Tile 0!");
}

function toggleBoardFullscreen() {
  const shell = document.getElementById("viewport3DShell");
  if (!shell) return;
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  const root = document.documentElement;
  if (fsEl || shell.classList.contains("viewport-fullscreen") || root.classList.contains("board-fullscreen")) {
    root.classList.remove("board-fullscreen");
    shell.classList.remove("viewport-fullscreen");
    if (fsEl && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (fsEl && document.webkitExitFullscreen) try { document.webkitExitFullscreen(); } catch (e) {}
    const btn = document.getElementById("boardFullscreenBtn"); if (btn) btn.textContent = "⛶ Fullscreen";
  } else {
    root.classList.add("board-fullscreen");
    const useCssFallback = () => {
      shell.classList.add("viewport-fullscreen");
      resizeThreeBoard();
    };
    if (root.requestFullscreen) {
      try {
        const request = root.requestFullscreen();
        if (request && typeof request.catch === "function") request.catch(useCssFallback);
      } catch (error) {
        useCssFallback();
      }
    } else if (root.webkitRequestFullscreen) {
      try { root.webkitRequestFullscreen(); } catch (e) { useCssFallback(); }
    } else {
      useCssFallback();
    }
    const btn = document.getElementById("boardFullscreenBtn"); if (btn) btn.textContent = "✕ Exit Full";
  }
  setTimeout(resizeThreeBoard, 180);
}

let boardResizeObserver = null;
function resizeThreeBoard() {
  const canvas = document.getElementById("realistic3dCanvas");
  if (!canvas) return;
  const width = Math.max(1, canvas.clientWidth || window.innerWidth);
  const height = Math.max(1, canvas.clientHeight || window.innerHeight);
  if (canvas.dataset.fallback2d === "true" && (canvas.width !== width || canvas.height !== height)) {
    canvas.width = width;
    canvas.height = height;
  }
  if (!Engine3D.renderer || !Engine3D.camera) return;
  Engine3D.renderer.setSize(width, height, false);
  Engine3D.camera.aspect = width / height;
  Engine3D.camera.updateProjectionMatrix();
}
function observeBoardCanvasSize(canvas) {
  const shell = document.getElementById("viewport3DShell");
  if (!canvas || !shell || typeof ResizeObserver === "undefined") return;
  if (boardResizeObserver) boardResizeObserver.disconnect();
  boardResizeObserver = new ResizeObserver(resizeThreeBoard);
  boardResizeObserver.observe(shell);
  boardResizeObserver.observe(canvas);
}
window.addEventListener("resize", resizeThreeBoard);
window.addEventListener("orientationchange", resizeThreeBoard);
function handleBoardFullscreenChange() {
  const shell = document.getElementById("viewport3DShell");
  const isFull = !!(document.fullscreenElement || document.webkitFullscreenElement);
  if (!isFull && shell) {
    document.documentElement.classList.remove("board-fullscreen");
    shell.classList.remove("viewport-fullscreen");
  }
  const button = document.getElementById("boardFullscreenBtn");
  if (button) button.textContent = isFull ? "✕ Exit Full" : "⛶ Fullscreen";
  resizeThreeBoard();
}
document.addEventListener("fullscreenchange", handleBoardFullscreenChange);
document.addEventListener("webkitfullscreenchange", handleBoardFullscreenChange);

function setBoardWeatherTheme() {
  const wSel = document.getElementById("boardWeatherSelect"), tSel = document.getElementById("boardThemeSelect");
  if (!appData.weatherState) appData.weatherState = { active: "clear", unlocked: ["clear", "rain", "sunset"] };
  if (wSel) appData.weatherState.active = wSel.value;
  if (tSel) appData.weatherState.theme = tSel.value;
  saveAppData(true);
  if (game.mode) Engine3D.init();
}

function randomizeBoardSky() {
  const isNight = (appData.weatherState?.active === "night") || (Math.random() > 0.65);
  const skies = (window.ASSET_MAP?.textures || []).filter(t => t.category === (isNight ? "textures/sky/night" : "textures/sky/day"));
  if (!appData.weatherState) appData.weatherState = { active: "clear", unlocked: ["clear", "rain", "sunset"] };
  appData.weatherState.skyPath = skies.length ? skies[Math.floor(Math.random() * skies.length)].path : "sky_01";
  saveAppData(true);
  if (game.mode) Engine3D.init();
  showToastBanner("🌌 Sky Updated", skies.length ? ("Loaded " + appData.weatherState.skyPath.split("/").pop()) : "Using sky_01 fallback!");
}

function togglePetOnBoard(enabled) {
  appData.walkPetOnBoard = !!enabled;
  saveAppData(true);
  if (game.mode) Engine3D.init();
}

function launchBoard(mode) {
  if (typeof showHome3DHub === "function") showHome3DHub(false);
  const tableDrawer = document.getElementById("home3DDrawer");
  if (tableDrawer) tableDrawer.classList.remove("open");
  if (window.Home3D) window.Home3D.paused = true;
  setTimeout(() => { window.dispatchEvent(new Event("resize")); if (typeof resizeThreeBoard === "function") resizeThreeBoard(); }, 90);
  switchMainTab("gamesTab", document.querySelector(".nav-tab[onclick*='gamesTab']"));
  game.mode = mode; game.turn = "p1"; game.p1.name = appData.p1Name; game.p2.name = appData.p2Name;
  document.getElementById("p1NameDisplay").textContent = appData.p1Name;
  document.getElementById("p2NameDisplay").textContent = appData.p2Name;
  document.getElementById("hubScreen").style.display = "none";
  document.getElementById("gameScreen").style.display = "block";
  document.getElementById("boardTitleBadge").textContent = mode.toUpperCase();
  document.getElementById("turnIndicator").textContent = "Turn: " + game.p1.name;
  const wSel = document.getElementById("boardWeatherSelect"); if (wSel) wSel.value = appData.weatherState?.active || "clear";
  const tSel = document.getElementById("boardThemeSelect"); if (tSel && appData.weatherState?.theme) tSel.value = appData.weatherState.theme;
  const petChk = document.getElementById("boardWalkPetToggle"); if (petChk) petChk.checked = !!appData.walkPetOnBoard;
  appData.stats.gamesPlayed = (appData.stats.gamesPlayed || 0) + 1; evaluateAll204Trophies();
  updateNitroHudBadge(); updatePowerUpHudButton();
  Engine3D.init();
}

function returnToHub() { game.mode = null; document.getElementById("gameScreen").style.display = "none"; document.getElementById("hubScreen").style.display = "block"; }
function setCameraPreset(p) {
  Engine3D.driverCam = (p === "driver");
  Engine3D.driverSteer = 0;
  Engine3D.driverLane = 0;
  const driverControls = document.getElementById("driverControls");
  if (driverControls) {
    driverControls.classList.toggle("active", Engine3D.driverCam);
    driverControls.setAttribute("aria-hidden", String(!Engine3D.driverCam));
  }
  if (p === "top") { Engine3D.cam.pitch = 1.48; Engine3D.cam.zoom = 1.05; }
  else if (p === "close") { Engine3D.cam.pitch = 0.42; Engine3D.cam.zoom = 1.65; }
  else if (p === "angle") { Engine3D.cam.pitch = 0.68; Engine3D.cam.zoom = 1.0; }
  // Toggle head/hair visibility cleanly in 1st-person driver cam
  ["p1", "p2"].forEach(pk => {
    const holder = Engine3D.carMeshes?.[pk]; if (!holder) return;
    const hideSelf = Engine3D.driverCam && pk === (game.turn || "p1");
    holder.traverse(ch => {
      if (ch.isMesh && /(head|hair|eyebrow|eye|face|hat|crown)/i.test(ch.name || "")) {
        ch.visible = !hideSelf;
      }
    });
  });
}
function setDriverSteering(direction) {
  if (!Engine3D.driverCam) return;
  Engine3D.driverSteer = Math.max(-1, Math.min(1, Number(direction) || 0));
}
window.setDriverSteering = setDriverSteering;

function handlePrimaryAction() {
  const pk = game.turn || "p1", other = pk === "p1" ? "p2" : "p1";
  if (frozenTurns[pk] > 0) {
    frozenTurns[pk] = 0; document.getElementById("spinResult").textContent = "❄️ Ice Thawed! Turn Skipped";
    game.turn = other; document.getElementById("turnIndicator").textContent = "Turn: " + game[game.turn].name;
    Engine3D.init(); return;
  }

  const mods = appData.carMods?.[pk] || {}, sys = appData.carPowerSystem?.[pk] || {};
  if (mods.v8Sound || sys.engine === "eng_hemi_v8") playV8EngineRev();

  const prevPos = game[pk].pos;
  let roll = Math.floor(Math.random() * 6) + 1;
  if (activeOverdrive[pk]) { activeOverdrive[pk] = false; roll *= 2; }
  if (sys.engine === "eng_turbo_v6" && roll >= 4) roll += 1;
  if (sys.engine === "eng_hemi_v8") roll += 1;

  game[pk].pos += roll;
  chooseLifeRoutes(pk, prevPos, game[pk].pos);
  appData.stats.rolls = (appData.stats.rolls || 0) + 1;

  const gap = game[other].pos - game[pk].pos;
  if (mods.draft && gap > 0 && gap <= 2) { game[pk].pos += 2; showToastBanner("💨 Slipstream Draft!", "+2 bonus spaces!"); }

  if (game[pk].pos % 4 === 0) {
    const chk = canCrossWeatherHazard(pk);
    if (!chk.ok) { game[pk].pos = Math.max(1, game[pk].pos - 1); showToastBanner("⛈️ Weather Detour!", chk.reason); }
  }

  if (mods.coinMagnet && Math.floor(game[pk].pos / 4) > Math.floor(prevPos / 4)) { awardCoins(3, "Coin Magnet Milestone!"); }
  if (sys.engine === "eng_ev_hyper" && game[pk].pos % 4 === 0) { awardCoins(5, "Electric Hyper-Drive Milestone!"); }

  if (mods.trail && Engine3D.spawnTrailBurst) Engine3D.spawnTrailBurst(pk, mods.trail);
  if (mods.dualExhaust && roll >= 6 && Engine3D.spawnTrailBurst) Engine3D.spawnTrailBurst(pk, "hearts");

  if (activeGhostTurns[pk] > 0) activeGhostTurns[pk]--;
  game.wheelAngle += 1.4; playTone(600, 0.14);
  document.getElementById("spinResult").textContent = "Rolled: " + roll + " (Space " + game[pk].pos + ")";
  saveAppData(); updateNitroHudBadge(); updatePowerUpHudButton();

  const zone = roll >= 5 ? 3 : (roll >= 3 ? 2 : 1);
  triggerCard(zone);
}

function triggerCard(zone) { const c = drawFilteredCard(zone); if (c) openCardPresentationModal(c, false); }

function chooseLifeRoutes(pk, fromPosition, toPosition) {
  if (game.mode !== "life") return;
  [5, 12].forEach(tile => {
    for (let crossed = fromPosition + 1; crossed <= toPosition; crossed++) {
      if (crossed % 16 !== tile) continue;
      const lap = Math.floor(crossed / 16);
      const key = lap + ":" + tile;
      if (game.routeChoices[pk][key]) continue;
      const firstOption = tile === 5 ? "College" : "Risky";
      const secondOption = tile === 5 ? "Career" : "Safe";
      const choice = confirm("Choose your road: OK for " + firstOption + ", Cancel for " + secondOption + ".");
      game.routeChoices[pk][key] = choice ? "left" : "right";
      sendNetPacket({ type: "LIFE_ROUTE_CHOICE", slot: pk, lap, tile, choice: game.routeChoices[pk][key] });
    }
  });
}

function replaceFallbackBoardCanvas(canvas) {
  if (!canvas || canvas.dataset.fallback2d !== "true") return canvas;
  const replacement = canvas.cloneNode(false);
  delete replacement.dataset.fallback2d;
  canvas.parentNode.replaceChild(replacement, canvas);
  Engine3D.orbitBound = false;
  Engine3D.renderer = null;
  return replacement;
}

Object.assign(Engine3D, {
  cam: { yaw: 0, pitch: 0.68, zoom: 1.0 }, driverCam: false, driverSteer: 0, driverLane: 0, driverControlsBound: false, petMesh: null,
  scene: null, camera: null, renderer: null, boardGroup: null,
  carMeshes: { p1: null, p2: null }, tileMarkers: [], wheelieTimer: { p1: 0, p2: 0 }, orbitBound: false,

  bindBoardOrbitControls(c) {
    if (this.orbitBound) return;
    this.orbitBound = true;
    let dragging = false, px = 0, py = 0, pinchDist = 0;
    c.addEventListener("pointerdown", e => { if (this.driverCam) return; dragging = true; px = e.clientX; py = e.clientY; c.style.cursor = "grabbing"; });
    window.addEventListener("pointerup", () => { dragging = false; c.style.cursor = "grab"; });
    c.addEventListener("pointermove", e => {
      if (!dragging || this.driverCam) return;
      this.cam.yaw -= (e.clientX - px) * 0.01;
      this.cam.pitch = Math.max(0.22, Math.min(1.48, this.cam.pitch + (e.clientY - py) * 0.008));
      px = e.clientX; py = e.clientY;
    });
    c.addEventListener("wheel", e => { e.preventDefault(); if (!this.driverCam) this.cam.zoom = Math.max(0.55, Math.min(2.2, this.cam.zoom - e.deltaY * 0.001)); }, { passive: false });
    c.addEventListener("touchstart", e => { if (e.touches.length === 2) pinchDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); }, { passive: true });
    c.addEventListener("touchmove", e => {
      if (e.touches.length === 2 && pinchDist > 0) {
        const nd = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        this.cam.zoom = Math.max(0.55, Math.min(2.2, this.cam.zoom * (nd / pinchDist)));
        pinchDist = nd;
      }
    }, { passive: true });
  },

  bindDriverControls() {
    if (this.driverControlsBound) return;
    this.driverControlsBound = true;
    const pressed = new Set();
    const isEditable = target => target && (target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(target.tagName));
    window.addEventListener("keydown", event => {
      if (!this.driverCam || !game.mode || isEditable(event.target)) return;
      const key = event.key.toLowerCase();
      if (!["arrowleft", "arrowright", "a", "d"].includes(key)) return;
      event.preventDefault();
      pressed.add(key);
      this.driverSteer = pressed.has("arrowleft") || pressed.has("a") ? -1 : (pressed.has("arrowright") || pressed.has("d") ? 1 : 0);
    });
    window.addEventListener("keyup", event => {
      const key = event.key.toLowerCase();
      if (!["arrowleft", "arrowright", "a", "d"].includes(key)) return;
      pressed.delete(key);
      this.driverSteer = pressed.has("arrowleft") || pressed.has("a") ? -1 : (pressed.has("arrowright") || pressed.has("d") ? 1 : 0);
    });
    window.addEventListener("blur", () => { pressed.clear(); this.driverSteer = 0; });
  },

  loadTintedGLB(assetKey, tintHex, targetSize, onLoaded, customGlbPath = null) {
    const manifest = typeof ASSET_MANIFEST !== "undefined" ? ASSET_MANIFEST : (window.ASSET_MANIFEST || {});
    const spec = manifest?.[assetKey];
    const glbUrl = customGlbPath || spec?.glb;
    const loader = typeof getGLTFLoader === "function" ? getGLTFLoader() : null;
    if (!glbUrl || !loader) return;
    loader.load(glbUrl, gltf => {
      const model = gltf.scene.clone();
      const box = new THREE.Box3().setFromObject(model), size = new THREE.Vector3();
      box.getSize(size);
      model.scale.setScalar((targetSize || 1.35) / (Math.max(size.x, size.y, size.z) || 1));
      const scaledBox = new THREE.Box3().setFromObject(model), center = new THREE.Vector3();
      scaledBox.getCenter(center);
      model.position.set(-center.x, -scaledBox.min.y, -center.z);
      if (tintHex) {
        model.traverse(ch => { if (ch.isMesh && ch.material) { ch.material = ch.material.clone(); ch.material.color.setHex(tintHex); } });
      }
      onLoaded(model);
    }, undefined, () => {
      if (customGlbPath && spec?.glb) this.loadTintedGLB(assetKey, tintHex, targetSize, onLoaded, null);
    });
  },

  spawnTrailBurst(pk, trailType) {
    if (!this.scene || !this.carMeshes?.[pk]) return;
    const origin = this.carMeshes[pk].position.clone(), isHearts = trailType === "hearts";
    for (let i = 0; i < 6; i++) {
      const geo = isHearts ? new THREE.OctahedronGeometry(0.14, 0) : new THREE.SphereGeometry(0.16 + Math.random() * 0.1, 8, 8);
      const mat = new THREE.MeshBasicMaterial({ color: isHearts ? (i % 2 === 0 ? 0xfb7185 : 0xfbbf24) : 0xe2e8f0, transparent: true, opacity: 0.85 });
      const puff = new THREE.Mesh(geo, mat);
      puff.position.set(origin.x + (Math.random() - 0.5) * 0.6, origin.y + 0.15, origin.z + (Math.random() - 0.5) * 0.6);
      this.scene.add(puff);
      let life = 0;
      const
anim = () => { life++; puff.position.y += 0.035; puff.rotation.y += 0.08; puff.material.opacity -= 0.025; if (life < 35 && puff.material.opacity > 0) requestAnimationFrame(anim); else { this.scene.remove(puff); geo.dispose(); mat.dispose(); } };
      anim();
    }
  },

  init() {
    let c = document.getElementById("realistic3dCanvas");
    if (!c) return;

    if (!window.THREE_READY) {
      document.getElementById("stageStatusText").textContent = "2D Classic Mode Active (Using images_2d PNG assets)";
      c.dataset.fallback2d = "true";
      const ctx = c.getContext("2d"); c.width = c.clientWidth || 600; c.height = 420;
      const draw2D = () => {
        ctx.fillStyle = "#140811"; ctx.fillRect(0, 0, c.width, c.height);
        if (Preloaded2DImages.life_board) ctx.drawImage(Preloaded2DImages.life_board, c.width / 2 - 170, 25, 340, 340);
        else { ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 4; ctx.strokeRect(c.width / 2 - 160, 40, 320, 320); }
        const p1Img = Preloaded2DImages[window.appData?.equippedCars?.p1] || Preloaded2DImages.car_default;
        const p2Img = Preloaded2DImages[window.appData?.equippedCars?.p2] || Preloaded2DImages.car_default;
        const p1X = c.width / 2 - 110 + ((game.p1.pos % 8) * 26), p2X = c.width / 2 - 110 + ((game.p2.pos % 8) * 26);
        if (p1Img) ctx.drawImage(p1Img, p1X, 140, 56, 56); else { ctx.fillStyle = "#fb7185"; ctx.beginPath(); ctx.arc(p1X + 20, 165, 16, 0, Math.PI * 2); ctx.fill(); }
        if (p2Img) ctx.drawImage(p2Img, p2X, 215, 56, 56); else { ctx.fillStyle = "#38bdf8"; ctx.beginPath(); ctx.arc(p2X + 20, 240, 16, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = "#fdf2f8"; ctx.font = "bold 13px sans-serif"; ctx.fillText(game.p1.name + " (Space " + game.p1.pos + ")", 18, 28);
        ctx.fillStyle = "#38bdf8"; ctx.fillText(game.p2.name + " (Space " + game.p2.pos + ")", 18, 48);
        if (game.mode) requestAnimationFrame(draw2D);
      };
      draw2D();
      return;
    }

    c = replaceFallbackBoardCanvas(c);
    this.bindBoardOrbitControls(c);
    if (!this.renderer) this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true });
    this.renderer.shadowMap.enabled = game.mode === "life";
    if (game.mode === "life") this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(c.clientWidth || 600, c.clientHeight || 420, false);
    this.bindDriverControls();
    this.scene = new THREE.Scene();

    const wId = window.appData?.weatherState?.active || "clear";
    const tId = window.appData?.weatherState?.theme || (wId === "blossom" ? "blossom" : (wId === "snow" ? "snow" : "forest"));
    const wSpec = WEATHER_CATALOG.find(x => x.id === wId) || { id: wId, sky: wId === "night" ? 0x070a1c : (wId === "blossom" ? 0xfce7f3 : 0x1a0b1e), fog: wId === "night" ? 0x090e26 : (wId === "blossom" ? 0xfbcfe8 : 0x241022), particle: wId === "blossom" ? "petal" : (wId === "snow" ? "snow" : (wId === "rain" ? "rain" : null)) };
    this.scene.background = new THREE.Color(wSpec.sky);
    this.scene.fog = new THREE.FogExp2(wSpec.fog, wId === "blossom" ? 0.015 : 0.02);
    this.boardGroup = new THREE.Group();
    this.scene.add(this.boardGroup);

    // Load sky texture from asset_map.json with sky_01 procedural gradient fallback
    const texLoader = new THREE.TextureLoader();
    const skyFolder = wId === "night" ? "textures/sky/night" : "textures/sky/day";
    const skyPool = (window.ASSET_MAP?.textures || []).filter(t => t.category === skyFolder);
    const chosenSky = (window.appData?.weatherState?.skyPath && window.appData.weatherState.skyPath !== "sky_01") ? window.appData.weatherState.skyPath : (skyPool.length ? skyPool[0].path : "sky_01");
    if (chosenSky && chosenSky !== "sky_01") {
      texLoader.load("./" + chosenSky, tex => {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 24, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
        this.boardGroup.add(dome);
      }, undefined, () => {});
    } else {
      const sC = document.createElement("canvas"); sC.width = 4; sC.height = 128; const sCtx = sC.getContext("2d");
      const grad = sCtx.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, wId === "night" ? "#030617" : (wId === "blossom" ? "#f9a8d4" : "#1e1b4b"));
      grad.addColorStop(0.65, wId === "night" ? "#1e1b4b" : (wId === "blossom" ? "#fce7f3" : "#4c1d95"));
      grad.addColorStop(1, wId === "night" ? "#0f172a" : "#fb7185");
      sCtx.fillStyle = grad; sCtx.fillRect(0, 0, 4, 128);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 16, 12), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sC), side: THREE.BackSide, fog: false }));
      this.boardGroup.add(dome);
    }

    this.camera = new THREE.PerspectiveCamera(42, (c.clientWidth || 600) / (c.clientHeight || 420), 0.1, 200);
    observeBoardCanvasSize(c);
    const sun = new THREE.DirectionalLight(wId === "night" ? 0xc7d2fe : 0xfffbeb, wId === "night" ? 0.75 : 1.35); sun.position.set(14, 24, 16);
    if (game.mode === "life") {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
      sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
      sun.shadow.camera.near = 0.5; sun.shadow.camera.far = 60;
      sun.shadow.camera.updateProjectionMatrix();
    }
    this.scene.add(new THREE.AmbientLight(wId === "blossom" ? 0xfce7f3 : 0xffe4e6, 0.72), sun);

    const getHillHeight = (x, z) => Math.sin(x * 0.28) * Math.cos(z * 0.28) * 1.15 + Math.max(0, 1.4 - Math.hypot(x, z) * 0.16);
    const groundModel = (model, x, z, targetSize) => {
      const bounds = new THREE.Box3().setFromObject(model), size = new THREE.Vector3();
      bounds.getSize(size);
      model.scale.setScalar(targetSize / (Math.max(size.x, size.y, size.z) || 1));
      bounds.setFromObject(model);
      model.position.x += x - (bounds.min.x + bounds.max.x) / 2;
      model.position.y += getHillHeight(x, z) - bounds.min.y;
      model.position.z += z - (bounds.min.z + bounds.max.z) / 2;
      return model;
    };
    const flattenTube = (geometry, curve, tubularSegments, radialSegments, verticalScale) => {
      const positions = geometry.attributes.position;
      const ringSize = radialSegments + 1;
      for (let ring = 0; ring <= tubularSegments; ring++) {
        const centerY = curve.getPointAt(ring / tubularSegments).y;
        for (let vertex = 0; vertex <= radialSegments; vertex++) {
          const index = ring * ringSize + vertex;
          positions.setY(index, centerY + (positions.getY(index) - centerY) * verticalScale);
        }
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    };

    const terrainGeo = new THREE.PlaneGeometry(24, 24, 64, 64); terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) posAttr.setY(i, getHillHeight(posAttr.getX(i), posAttr.getZ(i)));
    terrainGeo.computeVertexNormals();
    const isBlossom = (tId === "blossom" || wId === "blossom");
    const terrainColor = game.mode === "battleship" ? 0x0c4a6e : (isBlossom ? 0xf9a8d4 : (window.appData?.carMods?.carbonTable ? 0x1e293b : 0x3b162e));
    const terrainMat = new THREE.MeshStandardMaterial({ color: terrainColor, roughness: 0.78, metalness: 0.12 });
    const themeCat = tId === "blossom" ? "textures/terrain/leaves" : ("textures/terrain/" + tId);
    const tList = (window.ASSET_MAP?.textures || []).filter(t => t.category === themeCat && /diff|color|base/i.test(t.path));
    if (tList.length && game.mode !== "battleship") {
      texLoader.load("./" + tList[0].path, tex => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(4, 4); terrainMat.map = tex; terrainMat.color.setHex(isBlossom ? 0xfbcfe8 : 0xffffff); terrainMat.needsUpdate = true; });
    }
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.boardGroup.add(terrainMesh);

    const mainTrackPoints = Array.from({ length: 16 }, (_, index) => {
      const angle = (index / 16) * Math.PI * 2;
      const x = Math.cos(angle) * 6.8 + Math.sin(angle * 3) * 0.72;
      const z = Math.sin(angle) * 6.8 + Math.cos(angle * 2) * 0.48;
      return new THREE.Vector3(x, getHillHeight(x, z) + 0.24, z);
    });
    const lifeForkTiles = [5, 12];
    const getForkPoint = (tile, side) => {
      const before = mainTrackPoints[(tile + 15) % 16];
      const after = mainTrackPoints[(tile + 1) % 16];
      const tangentX = after.x - before.x, tangentZ = after.z - before.z;
      const length = Math.hypot(tangentX, tangentZ) || 1;
      const normalX = -tangentZ / length, normalZ = tangentX / length;
      const base = mainTrackPoints[tile];
      const x = base.x + normalX * side * 1.65;
      const z = base.z + normalZ * side * 1.65;
      return new THREE.Vector3(x, getHillHeight(x, z) + 0.24, z);
    };
    const getTileTrackPoint = (tile, slot, absolutePosition) => {
      const index = ((tile % 16) + 16) % 16;
      const point = mainTrackPoints[index].clone();
      if (game.mode !== "life" || !lifeForkTiles.includes(index)) return point;
      const lap = Math.floor(absolutePosition / 16);
      const choice = game.routeChoices?.[slot]?.[lap + ":" + index] || "left";
      const branch = getForkPoint(index, choice === "left" ? -1 : 1);
      branch.y = getHillHeight(branch.x, branch.z) + 0.13;
      return branch;
    };
    const roadCurves = game.mode === "life"
      ? [
          new THREE.CatmullRomCurve3(mainTrackPoints.slice(0, 5), false, "catmullrom", 0.5),
          new THREE.CatmullRomCurve3(mainTrackPoints.slice(6, 12), false, "catmullrom", 0.5),
          new THREE.CatmullRomCurve3([mainTrackPoints[13], mainTrackPoints[14], mainTrackPoints[15], mainTrackPoints[0]], false, "catmullrom", 0.5)
        ]
      : [new THREE.CatmullRomCurve3(mainTrackPoints, true, "catmullrom", 0.5)];
    const roadMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe185d, emissiveIntensity: 0.35, roughness: 0.42 });
    const rList = (window.ASSET_MAP?.textures || []).filter(t => t.category.indexOf("textures/roads/") === 0 && /diff|color|road/i.test(t.path));
    if (rList.length) {
      texLoader.load("./" + rList[0].path, tex => { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(8, 1); roadMat.map = tex; roadMat.emissiveIntensity = 0.12; roadMat.needsUpdate = true; });
    }
    roadCurves.forEach(roadCurve => {
      const roadGeo = new THREE.TubeGeometry(roadCurve, 120, 0.72, 8, game.mode !== "life");
      flattenTube(roadGeo, roadCurve, 120, 8, 0.12);
      this.boardGroup.add(new THREE.Mesh(roadGeo, roadMat));
    });
    if (game.mode === "life") {
      const forkLabels = [
        { tile: 5, labels: ["COLLEGE", "CAREER"], colors: [0x38bdf8, 0xfbbf24] },
        { tile: 12, labels: ["RISKY", "SAFE"], colors: [0xf43f5e, 0x34d399] }
      ];
      forkLabels.forEach(fork => {
        [-1, 1].forEach(side => {
          const routePoint = getForkPoint(fork.tile, side);
          routePoint.y = getHillHeight(routePoint.x, routePoint.z) + 0.13;
          const start = mainTrackPoints[(fork.tile + 15) % 16].clone();
          const end = mainTrackPoints[(fork.tile + 1) % 16].clone();
          const routeCurve = new THREE.CatmullRomCurve3([start, routePoint, end], false, "catmullrom", 0.35);
          const color = fork.colors[side < 0 ? 0 : 1];
          const pathMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, roughness: 0.5 });
          const branchRoad = new THREE.TubeGeometry(routeCurve, 48, 0.48, 8, false);
          flattenTube(branchRoad, routeCurve, 48, 8, 0.12);
          this.boardGroup.add(new THREE.Mesh(branchRoad, pathMat));

          const choicePad = new THREE.Mesh(
            new THREE.CylinderGeometry(0.55, 0.62, 0.16, 20),
            new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.75 })
          );
          choicePad.position.set(routePoint.x, routePoint.y + 0.12, routePoint.z);
          this.boardGroup.add(choicePad);

          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.055, 0.075, 1.15, 8),
            new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.8 })
          );
          post.position.set(routePoint.x, routePoint.y + 0.8, routePoint.z);
          this.boardGroup.add(post);
          const signCanvas = document.createElement("canvas");
          signCanvas.width = 512; signCanvas.height = 192;
          const signContext = signCanvas.getContext("2d");
          signContext.fillStyle = "#160b17";
          signContext.fillRect(0, 0, signCanvas.width, signCanvas.height);
          signContext.strokeStyle = "#" + color.toString(16).padStart(6, "0");
          signContext.lineWidth = 12;
          signContext.strokeRect(6, 6, 500, 180);
          signContext.fillStyle = "#fff";
          signContext.font = "bold 58px sans-serif";
          signContext.textAlign = "center";
          signContext.textBaseline = "middle";
          signContext.fillText(fork.labels[side < 0 ? 0 : 1], 256, 96);
          const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(signCanvas), depthTest: false }));
          sign.scale.set(2.55, 0.95, 1);
          sign.position.set(routePoint.x, routePoint.y + 1.75, routePoint.z);
          this.boardGroup.add(sign);
        });
      });
    }

    // Scatter 3D trees, buildings, props & 2D transparent decals from asset_map.json
    const treeModels = (window.ASSET_MAP?.models || []).filter(m => m.category === "models/trees");
    const bldgModels = (window.ASSET_MAP?.models || []).filter(m => m.category === "models/buildings");
    const decalTexs = (window.ASSET_MAP?.textures || []).filter(t => t.category === "textures/props" && /leaf|graffiti|decal|sign|line/i.test(t.path));
    const scatterGroup = new THREE.Group(); this.boardGroup.add(scatterGroup);
    const gltfLoader = typeof getGLTFLoader === "function" ? getGLTFLoader() : null;
    if (game.mode === "life") {
      const boardProps = window.ASSET_MAP?.boardProps || {};
      const shadowize = root => root.traverse(child => {
        if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; }
      });
      const addPart = (parent, geometry, material, x, y, z, rotationY) => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        if (rotationY) mesh.rotation.y = rotationY;
        mesh.castShadow = true; mesh.receiveShadow = true;
        parent.add(mesh);
        return mesh;
      };
      const boxMaterial = (color, roughness = 0.72, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
      const makeSign = (parent, text, color, x, y, z, width) => {
        const canvas = document.createElement("canvas");
        canvas.width = 512; canvas.height = 160;
        const context = canvas.getContext("2d");
        context.fillStyle = "#201226"; context.fillRect(0, 0, 512, 160);
        context.strokeStyle = "#" + color.toString(16).padStart(6, "0"); context.lineWidth = 12;
        context.strokeRect(6, 6, 500, 148);
        context.fillStyle = "#fff7ed"; context.font = "bold 54px sans-serif";
        context.textAlign = "center"; context.textBaseline = "middle";
        context.fillText(text, 256, 80, 460);
        const sign = addPart(parent, new THREE.PlaneGeometry(width, width * 0.32),
          new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), side: THREE.DoubleSide }),
          x, y, z);
        sign.castShadow = false;
        return sign;
      };
      const makeBuildingFallback = kind => {
        const group = new THREE.Group();
        const palette = {
          college: { wall: 0xd8c6a5, trim: 0x78553a, roof: 0x3b4058, glass: 0x78bce0, label: "COLLEGE", labelColor: 0x38bdf8 },
          career_office: { wall: 0xaab8c8, trim: 0x334155, roof: 0x26384e, glass: 0x71d2e8, label: "CAREERS", labelColor: 0xfbbf24 },
          shop_cafe: { wall: 0xf3d8b5, trim: 0x9a4f52, roof: 0x6b3542, glass: 0x94d8d2, label: "CAFE", labelColor: 0xfb7185 },
          house_starter: { wall: 0xe7c69b, trim: 0x8e5e43, roof: 0x813b4b, glass: 0x8bc6dc, label: "HOME", labelColor: 0x34d399 },
          mansion: { wall: 0xf0e3cb, trim: 0x806447, roof: 0x3d344e, glass: 0x83c9e8, label: "ESTATE", labelColor: 0xfbbf24 }
        }[kind];
        const config = {
          college: { width: 2.75, height: 1.85, depth: 1.75, floors: 2 },
          career_office: { width: 2.05, height: 2.75, depth: 1.65, floors: 3 },
          shop_cafe: { width: 1.9, height: 1.35, depth: 1.55, floors: 1 },
          house_starter: { width: 1.65, height: 1.35, depth: 1.45, floors: 1 },
          mansion: { width: 2.75, height: 1.8, depth: 1.8, floors: 2 }
        }[kind];
        const { width, height, depth, floors } = config;
        const wallMat = boxMaterial(palette.wall), trimMat = boxMaterial(palette.trim), roofMat = boxMaterial(palette.roof);
        const glassMat = new THREE.MeshStandardMaterial({ color: palette.glass, emissive: palette.glass, emissiveIntensity: 0.12, roughness: 0.22, metalness: 0.18 });
        const foundationH = 0.16;
        addPart(group, new THREE.BoxGeometry(width + 0.2, foundationH, depth + 0.2), trimMat, 0, foundationH / 2, 0);
        addPart(group, new THREE.BoxGeometry(width, height, depth), wallMat, 0, foundationH + height / 2, 0);
        addPart(group, new THREE.BoxGeometry(width + 0.14, 0.12, depth + 0.14), trimMat, 0, foundationH + height - 0.04, 0);
        const windowRows = floors === 1 ? [foundationH + height * 0.57] : Array.from({ length: floors }, (_, i) => foundationH + height * ((i + 0.5) / floors));
        const columns = kind === "career_office" ? 4 : (kind === "shop_cafe" ? 3 : 4);
        const windowWidth = Math.min(0.3, width / (columns * 2.1));
        windowRows.forEach((wy, row) => {
          for (let col = 0; col < columns; col++) {
            const wx = -width * 0.34 + col * (width * 0.68 / Math.max(1, columns - 1));
            const wh = kind === "career_office" ? 0.43 : (kind === "shop_cafe" ? 0.48 : 0.34);
            addPart(group, new THREE.BoxGeometry(windowWidth, wh, 0.045), glassMat, wx, wy, depth / 2 + 0.025);
            addPart(group, new THREE.BoxGeometry(windowWidth + 0.075, 0.045, 0.075), trimMat, wx, wy - wh / 2 - 0.025, depth / 2 + 0.035);
            if (kind === "career_office") {
              addPart(group, new THREE.BoxGeometry(0.035, wh + 0.06, 0.06), trimMat, wx, wy, depth / 2 + 0.045);
            }
          }
          if (row < windowRows.length - 1) addPart(group, new THREE.BoxGeometry(width + 0.06, 0.07, depth + 0.08), trimMat, 0, foundationH + height * (row + 1) / floors, 0);
        });
        addPart(group, new THREE.BoxGeometry(0.36, 0.68, 0.08), trimMat, 0, foundationH + 0.34, depth / 2 + 0.05);
        addPart(group, new THREE.BoxGeometry(0.06, 0.13, 0.025), boxMaterial(0xfbbf24, 0.35, 0.55), 0.1, foundationH + 0.34, depth / 2 + 0.1);

        if (kind === "college" || kind === "mansion") {
          [-1, 1].forEach(side => {
            const wingW = kind === "college" ? 0.58 : 0.72;
            addPart(group, new THREE.BoxGeometry(wingW, height * 0.72, depth * 0.94), wallMat,
              side * (width * 0.39), foundationH + height * 0.36, 0);
            addPart(group, new THREE.BoxGeometry(wingW + 0.12, 0.1, depth + 0.05), roofMat,
              side * (width * 0.39), foundationH + height * 0.73, 0);
          });
        }
        if (kind === "college") {
          for (let col = -1; col <= 1; col++) {
            addPart(group, new THREE.CylinderGeometry(0.07, 0.09, 0.92, 10), boxMaterial(0xf0e4cc),
              col * 0.4, foundationH + 0.46, depth / 2 + 0.12);
          }
          addPart(group, new THREE.BoxGeometry(1.55, 0.16, 0.34), trimMat, 0, foundationH + height + 0.12, depth / 2 + 0.08);
          makeSign(group, palette.label, palette.labelColor, 0, foundationH + height + 0.12, depth / 2 + 0.26, 1.42);
        } else if (kind === "career_office") {
          addPart(group, new THREE.BoxGeometry(width + 0.2, 0.12, depth + 0.18), roofMat, 0, foundationH + height + 0.02, 0);
          addPart(group, new THREE.BoxGeometry(0.72, 0.12, 0.12), boxMaterial(0xfbbf24, 0.3, 0.35),
            0, foundationH + height + 0.14, depth / 2 + 0.12);
          makeSign(group, palette.label, palette.labelColor, 0, foundationH + height * 0.78, depth / 2 + 0.1, 1.18);
        } else if (kind === "shop_cafe") {
          addPart(group, new THREE.BoxGeometry(width + 0.36, 0.13, depth + 0.28), roofMat, 0, foundationH + height + 0.08, 0);
          addPart(group, new THREE.BoxGeometry(width + 0.22, 0.24, 0.42), boxMaterial(0xfb7185), 0, foundationH + height * 0.72, depth / 2 + 0.18);
          makeSign(group, palette.label, palette.labelColor, 0, foundationH + height * 0.72, depth / 2 + 0.4, 1.05);
          [-0.48, 0.48].forEach(x => addPart(group, new THREE.CylinderGeometry(0.025, 0.03, 0.8, 8), trimMat, x, foundationH + 0.4, depth / 2 + 0.3));
          [-0.53, 0.53].forEach(x => {
            addPart(group, new THREE.CylinderGeometry(0.12, 0.12, 0.055, 12), trimMat, x, 0.38, depth / 2 + 0.62);
            addPart(group, new THREE.CylinderGeometry(0.025, 0.025, 0.34, 8), trimMat, x, 0.2, depth / 2 + 0.62);
          });
        } else {
          const roof = addPart(group, new THREE.ConeGeometry(width * 0.78, kind === "mansion" ? 0.8 : 0.68, 4), roofMat,
            0, foundationH + height + (kind === "mansion" ? 0.38 : 0.32), 0, Math.PI / 4);
          roof.scale.z = depth / width;
          if (kind === "house_starter") {
            addPart(group, new THREE.BoxGeometry(0.24, 0.52, 0.24), trimMat, width * 0.28, foundationH + height + 0.56, -depth * 0.22);
          } else {
            [-0.82, 0.82].forEach(x => {
              addPart(group, new THREE.ConeGeometry(0.38, 0.58, 4), roofMat, x, foundationH + height + 0.53, 0, Math.PI / 4);
              addPart(group, new THREE.BoxGeometry(0.12, 0.36, 0.12), trimMat, x, foundationH + height + 0.21, 0);
            });
          }
          makeSign(group, palette.label, palette.labelColor, 0, foundationH + height + 0.1, depth / 2 + 0.08, 0.82);
        }
        return group;
      };
      const makeBridgeFallback = () => {
        const group = new THREE.Group();
        const stone = boxMaterial(0x9a7a68), deck = boxMaterial(0x86614a), rail = boxMaterial(0xe4c49c);
        addPart(group, new THREE.BoxGeometry(3.4, 0.28, 1.15), deck, 0, 0.55, 0);
        addPart(group, new THREE.BoxGeometry(3.55, 0.13, 1.32), boxMaterial(0xc69b6b), 0, 0.74, 0);
        [-1.25, 1.25].forEach(x => {
          addPart(group, new THREE.BoxGeometry(0.22, 0.75, 0.42), stone, x, 0.28, 0);
          addPart(group, new THREE.BoxGeometry(0.1, 0.44, 1.16), rail, x, 1.0, 0);
          for (let post = -1; post <= 1; post++) {
            addPart(group, new THREE.BoxGeometry(0.12, 0.55, 0.12), stone, x, 0.98, post * 0.48);
          }
        });
        [-0.74, 0, 0.74].forEach(z => addPart(group, new THREE.BoxGeometry(0.42, 0.035, 0.035), boxMaterial(0x5b3b32), 0, 0.83, z));
        return group;
      };
      const makeWheelFallback = () => {
        const group = new THREE.Group();
        const metal = boxMaterial(0xd3a74f, 0.3, 0.72), trim = boxMaterial(0x6d3552, 0.45, 0.3);
        const wheel = new THREE.Group(); wheel.position.set(0, 1.6, 0.05); group.add(wheel);
        addPart(wheel, new THREE.TorusGeometry(1.18, 0.09, 12, 32), metal, 0, 0, 0);
        addPart(wheel, new THREE.TorusGeometry(0.96, 0.035, 8, 28), trim, 0, 0, 0.015);
        for (let i = 0; i < 10; i++) {
          const angle = i * Math.PI * 2 / 10;
          const spoke = addPart(wheel, new THREE.BoxGeometry(0.055, 1.9, 0.08), metal, 0, 0, 0.04);
          spoke.rotation.z = angle;
          const gondola = addPart(wheel, new THREE.BoxGeometry(0.27, 0.23, 0.22),
            boxMaterial(i % 2 ? 0xfb7185 : 0x38bdf8, 0.35, 0.22),
            Math.sin(angle) * 1.08, Math.cos(angle) * 1.08, 0.13);
          gondola.rotation.z = -angle;
        }
        addPart(wheel, new THREE.CylinderGeometry(0.22, 0.22, 0.24, 16), metal, 0, 0, 0.08);
        addPart(group, new THREE.BoxGeometry(0.22, 1.42, 0.24), trim, 0, 0.72, 0);
        [-0.77, 0.77].forEach(x => {
          const leg = addPart(group, new THREE.BoxGeometry(0.14, 1.55, 0.18), metal, x, 0.72, -0.02);
          leg.rotation.z = x < 0 ? -0.24 : 0.24;
        });
        addPart(group, new THREE.BoxGeometry(2.35, 0.12, 0.22), trim, 0, 0.08, 0);
        return group;
      };
      const makeLampFallback = () => {
        const group = new THREE.Group();
        const iron = boxMaterial(0x293449, 0.38, 0.68);
        const glow = new THREE.MeshStandardMaterial({ color: 0xffe6a3, emissive: 0xffbf55, emissiveIntensity: 0.85, roughness: 0.3 });
        addPart(group, new THREE.CylinderGeometry(0.12, 0.18, 0.16, 10), iron, 0, 0.08, 0);
        addPart(group, new THREE.CylinderGeometry(0.045, 0.07, 2.05, 10), iron, 0, 1.12, 0);
        addPart(group, new THREE.BoxGeometry(0.45, 0.07, 0.07), iron, 0.18, 2.12, 0);
        addPart(group, new THREE.ConeGeometry(0.25, 0.28, 8), iron, 0.36, 2.08, 0);
        addPart(group, new THREE.SphereGeometry(0.14, 12, 10), glow, 0.36, 1.9, 0);
        return group;
      };
      const makeRoadsideFallback = type => {
        const group = new THREE.Group(), wood = boxMaterial(0x76513d), dark = boxMaterial(0x334155);
        if (type === "sign") {
          addPart(group, new THREE.CylinderGeometry(0.045, 0.06, 1.15, 8), wood, 0, 0.58, 0);
          addPart(group, new THREE.BoxGeometry(0.92, 0.42, 0.08), wood, 0, 1.12, 0);
          makeSign(group, "LIFE", 0xfbbf24, 0, 1.12, 0.052, 0.78);
        } else if (type === "bench") {
          addPart(group, new THREE.BoxGeometry(0.95, 0.12, 0.32), wood, 0, 0.46, 0);
          addPart(group, new THREE.BoxGeometry(0.95, 0.38, 0.1), wood, 0, 0.72, -0.11);
          [-0.36, 0.36].forEach(x => addPart(group, new THREE.BoxGeometry(0.1, 0.43, 0.3), dark, x, 0.22, 0));
          for (let i = 0; i < 3; i++) addPart(group, new THREE.BoxGeometry(0.9, 0.035, 0.045), boxMaterial(0xc1956a), 0, 0.4 + i * 0.17, -0.11);
        } else {
          addPart(group, new THREE.CylinderGeometry(0.18, 0.23, 0.4, 12), boxMaterial(0x8f6870), 0, 0.2, 0);
          [-0.12, 0.12].forEach(x => addPart(group, new THREE.SphereGeometry(0.2, 10, 8), boxMaterial(isBlossom ? 0xf472b6 : 0x2d7b50), x, 0.52, 0));
          addPart(group, new THREE.SphereGeometry(0.16, 10, 8), boxMaterial(isBlossom ? 0xfbcfe8 : 0x3d965f), 0, 0.7, 0.04);
        }
        return group;
      };
      const addLifeAsset = (key, x, z, targetSize, fallbackFactory, pathOverride) => {
        const fallback = fallbackFactory();
        fallback.position.set(x, getHillHeight(x, z), z);
        shadowize(fallback);
        scatterGroup.add(fallback);
        const path = pathOverride === false ? null : (pathOverride || boardProps[key] || ("./models/board/" + key + ".glb"));
        if (!gltfLoader || !path) return;
        gltfLoader.load(path, gltf => {
          const model = groundModel(gltf.scene.clone(true), x, z, targetSize);
          shadowize(model);
          scatterGroup.remove(fallback);
          scatterGroup.add(model);
        }, undefined, () => {});
      };

      [
        ["college", -8.65, -2.35, 2.8],
        ["career_office", 8.55, -2.55, 2.8],
        ["shop_cafe", 0.25, 9.15, 2.25],
        ["house_starter", 4.35, -9.05, 2.0],
        ["mansion", -4.25, 9.05, 3.0]
      ].forEach(([key, x, z, size]) => addLifeAsset(key, x, z, size, () => makeBuildingFallback(key)));
      addLifeAsset("bridge", -9.1, 4.55, 3.65, makeBridgeFallback);
      addLifeAsset("spin_wheel", 0, 0, 3.7, makeWheelFallback);

      [
        [-6.4, -6.4], [6.25, -6.55], [-6.5, 6.25], [6.45, 6.1]
      ].forEach(([x, z]) => addLifeAsset("streetlamp", x, z, 2.45, makeLampFallback));
      addLifeAsset("archway", 0, -7.45, 3.4, () => {
        const group = new THREE.Group(), stone = boxMaterial(0xa58a78), cap = boxMaterial(0x4c3548);
        [-1.15, 1.15].forEach(x => {
          addPart(group, new THREE.BoxGeometry(0.35, 1.65, 0.38), stone, x, 0.82, 0);
          addPart(group, new THREE.BoxGeometry(0.52, 0.18, 0.52), cap, x, 1.7, 0);
        });
        addPart(group, new THREE.BoxGeometry(2.55, 0.28, 0.4), cap, 0, 1.9, 0);
        makeSign(group, "LIFE", 0xfbbf24, 0, 1.9, 0.22, 1.15);
        return group;
      });
      addLifeAsset("landmark_fountain", 0, 4.1, 2.15, () => {
        const group = new THREE.Group(), stone = boxMaterial(0xc4a2a3, 0.48, 0.18);
        addPart(group, new THREE.CylinderGeometry(0.92, 1.02, 0.25, 24), stone, 0, 0.13, 0);
        addPart(group, new THREE.CylinderGeometry(0.68, 0.76, 0.16, 24), boxMaterial(0x7dd3fc, 0.25, 0.3), 0, 0.31, 0);
        addPart(group, new THREE.CylinderGeometry(0.15, 0.22, 0.62, 12), stone, 0, 0.62, 0);
        addPart(group, new THREE.CylinderGeometry(0.42, 0.52, 0.15, 20), stone, 0, 0.98, 0);
        addPart(group, new THREE.SphereGeometry(0.17, 12, 10), boxMaterial(0x7dd3fc, 0.2, 0.35), 0, 1.2, 0);
        return group;
      });
      [
        { x: -5.3, z: -8.2, type: "bench" },
        { x: 6.7, z: 8.5, type: "bench" },
        { x: -6.4, z: 0.2, type: "sign" },
        { x: 6.3, z: 0.3, type: "sign" },
        { x: -2.8, z: -7.9, type: "shrub" },
        { x: 2.8, z: 7.9, type: "shrub" }
      ].forEach(prop => {
        const pathKey = prop.type === "shrub" ? "araxhs_low_poly_6022" : "streetlamp";
        addLifeAsset(pathKey, prop.x, prop.z, prop.type === "bench" ? 1.2 : 0.85,
          () => makeRoadsideFallback(prop.type),
          prop.type === "shrub" ? (boardProps[pathKey] || ("./models/board/" + pathKey + ".glb")) : false);
      });
      if (gltfLoader && treeModels.length) {
        [
          [-10.2, -6.1], [10.1, 5.4], [-1.1, 10.6], [1.0, -10.6]
        ].forEach(([x, z], index) => {
          const fallback = makeRoadsideFallback("shrub");
          fallback.position.set(x, getHillHeight(x, z), z);
          scatterGroup.add(fallback);
          const pick = treeModels[index % treeModels.length];
          gltfLoader.load("./" + pick.path, gltf => {
            const model = groundModel(gltf.scene.clone(true), x, z, 1.65);
            shadowize(model);
            if (isBlossom) model.traverse(child => {
              if (child.isMesh && child.material) {
                child.material = child.material.clone();
                child.material.color.setHex(0xf9a8d4);
              }
            });
            scatterGroup.remove(fallback);
            scatterGroup.add(model);
          }, undefined, () => {});
        });
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.2, rad = (i % 2 === 0) ? 9.4 : 4.2;
        const sx = Math.cos(ang) * rad, sz = Math.sin(ang) * rad, sy = getHillHeight(sx, sz);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.7, 8), new THREE.MeshStandardMaterial({ color: 0x5c3a21 }));
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.0, 8), new THREE.MeshStandardMaterial({ color: isBlossom ? 0xf472b6 : 0x166534 }));
        trunk.position.set(sx, sy + 0.35, sz); crown.position.set(sx, sy + 0.95, sz);
        scatterGroup.add(trunk, crown);
        if (gltfLoader && treeModels.length && i < 4) {
          const pick = treeModels[i % treeModels.length];
          gltfLoader.load("./" + pick.path, gltf => {
            const m = groundModel(gltf.scene.clone(), sx, sz, 1.35);
            if (isBlossom) m.traverse(ch => { if (ch.isMesh && ch.material) { ch.material = ch.material.clone(); ch.material.color.setHex(0xf9a8d4); } });
            scatterGroup.remove(trunk, crown); scatterGroup.add(m);
          }, undefined, () => {});
        } else if (i === 5) {
          const buildingFallback = new THREE.Group();
          const buildingBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 1.35), new THREE.MeshStandardMaterial({ color: 0x9a6b55, roughness: 0.78 }));
          const buildingRoof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.75, 4), new THREE.MeshStandardMaterial({ color: 0x5b2333, roughness: 0.72 }));
          buildingBase.position.y = 0.75;
          buildingRoof.position.y = 1.875;
          buildingFallback.position.y = getHillHeight(0, 0);
          buildingFallback.add(buildingBase, buildingRoof);
          scatterGroup.add(buildingFallback);
          if (gltfLoader && bldgModels.length) {
            const pickB = bldgModels[i % bldgModels.length];
            gltfLoader.load("./" + pickB.path, gltf => {
              const m = groundModel(gltf.scene.clone(), 0, 0, 2.1);
              scatterGroup.remove(buildingFallback);
              scatterGroup.add(m);
            }, undefined, () => {});
          }
        }
      }
    }
    if (decalTexs.length) {
      texLoader.load("./" + decalTexs[0].path, tex => {
        for (let d = 0; d < 4; d++) {
          const ang = (d / 4) * Math.PI * 2 + 0.55, dx = Math.cos(ang) * 5.2, dz = Math.sin(ang) * 5.2;
          const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.72, depthWrite: false }));
          plane.rotation.x = -Math.PI / 2; plane.position.set(dx, getHillHeight(dx, dz) + 0.08, dz);
          scatterGroup.add(plane);
        }
      });
    }

    roadCurves.forEach(roadCurve => {
      const stripeGeo = new THREE.TubeGeometry(roadCurve, 120, 0.08, 6, game.mode !== "life");
      flattenTube(stripeGeo, roadCurve, 120, 6, 0.18);
      const stripeMesh = new THREE.Mesh(stripeGeo, new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.85 }));
      stripeMesh.position.y = 0.12; this.boardGroup.add(stripeMesh);
    });

    this.tileMarkers = [];
    for (let t = 0; t < 16; t++) {
      const markerPoint = mainTrackPoints[t], tx = markerPoint.x, tz = markerPoint.z, ty = getHillHeight(tx, tz) + 0.36;
      const isM = t % 4 === 0;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(isM ? 0.56 : 0.42, isM ? 0.62 : 0.48, 0.12, 20), new THREE.MeshStandardMaterial({ color: isM ? 0xfbbf24 : 0x38bdf8, emissive: isM ? 0xd97706 : 0x0284c7, emissiveIntensity: isM ? 0.95 : 0.6 }));
      pad.position.set(tx, ty, tz); this.boardGroup.add(pad); this.tileMarkers.push({ mesh: pad, isMilestone: isM });
    }

    if (wSpec.hazard) {
      const hCol = wSpec.hazard === "puddles" ? 0x38bdf8 : (wSpec.hazard === "snowdrift" ? 0xf8fafc : 0xfbbf24);
      for (let h = 0; h < 5; h++) {
        const ang = (h / 5) * Math.PI * 2 + 0.4, hx = Math.cos(ang) * 6.8, hz = Math.sin(ang) * 6.8;
        const haz = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, wSpec.hazard === "puddles" ? 0.04 : 0.35, 16), new THREE.MeshStandardMaterial({ color: hCol, transparent: true, opacity: 0.82 }));
        haz.position.set(hx, getHillHeight(hx, hz) + 0.09, hz); this.boardGroup.add(haz);
      }
    }

    if (wSpec.particle) {
      const pCount = 240, pGeo = new THREE.BufferGeometry(), pPos = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount * 3; i += 3) { pPos[i] = (Math.random() - 0.5) * 24; pPos[i + 1] = Math.random() * 14; pPos[i + 2] = (Math.random() - 0.5) * 24; }
      pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
      const pCol = wSpec.particle === "rain" ? 0x7dd3fc : (wSpec.particle === "petal" ? 0xfda4af : (wSpec.particle === "snow" ? 0xffffff : 0xfbbf24));
      const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: pCol, size: wSpec.particle === "rain" ? 0.14 : 0.24 }));
      this.boardGroup.add(pts);
      const animW = () => { if (!pts.parent) return; const arr = pts.geometry.attributes.position.array; for (let i = 1; i < arr.length; i += 3) { arr[i] -= wSpec.particle === "rain" ? 0.24 : 0.06; if (arr[i] < 0) arr[i] = 14; } pts.geometry.attributes.position.needsUpdate = true; requestAnimationFrame(animW); };
      animW();
    }

    const spawnPlayerToken = (pk, zOff) => {
      const mods = window.appData?.carMods?.[pk] || { body: pk === "p1" ? "#fb7185" : "#38bdf8", trim: "#ffffff" };
      const bMods = window.appData?.boardTokenMods?.[pk] || {};
      const sys = window.appData?.carPowerSystem?.[pk] || {};
      const bodyHex = new THREE.Color(mods.body).getHex(), trimHex = new THREE.Color(mods.trim).getHex();
      const holder = new THREE.Group(); holder.position.set(-4, 0.45, zOff);

      const tokenMat = new THREE.MeshStandardMaterial({ color: bodyHex, metalness: 0.55, roughness: 0.22 });
      const accentMat = new THREE.MeshStandardMaterial({ color: trimHex, emissive: trimHex, emissiveIntensity: 0.35, metalness: 0.7 });

      if (game.mode === "battleship") {
        const hullLen = bMods.fleetHull === "superyacht" ? 1.85 : (bMods.fleetHull === "racer" ? 1.65 : 1.35);
        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, hullLen), tokenMat); hull.position.y = 0.22;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, hullLen * 0.45), accentMat); cabin.position.set(0, 0.44, -0.1);
        holder.add(hull, cabin);
        if (bMods.fleetHull === "galleon") { const sail = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.75), new THREE.MeshStandardMaterial({ color: 0xfda4af, side: THREE.DoubleSide })); sail.position.set(0, 0.72, 0.1); holder.add(sail); }
        const glbKey = bMods.fleetHull === "superyacht" ? "superyacht" : (bMods.fleetHull === "galleon" ? "galleon" : "yacht_racer");
        this.loadTintedGLB(glbKey, bodyHex, 1.45, m => { while (holder.children.length > 0) holder.remove(holder.children[0]); holder.add(m); });
        this.boardGroup.add(holder); this.carMeshes[pk] = holder; return;
      }

      if (game.mode === "monopoly" || game.mode === "clue" || game.mode === "chutes" || game.mode === "candyland") {
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), tokenMat); gem.position.y = 0.45;
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 10, 20), accentMat); halo.rotation.x = Math.PI / 2; halo.position.y = 0.45;
        holder.add(gem, halo);
        const glbKey = game.mode === "monopoly" ? (bMods.estatesToken === "ring" ? "token_ring" : "token_key") : (game.mode === "clue" ? (bMods.manorToken === "mask" ? "token_mask" : "token_magnifier") : (game.mode === "chutes" ? "token_cupid_heart" : "token_crown"));
        this.loadTintedGLB(glbKey, bodyHex, 1.15, m => { while (holder.children.length > 0) holder.remove(holder.children[0]); holder.add(m); });
        this.boardGroup.add(holder); this.carMeshes[pk] = holder; return;
      }

      const eqCarId = window.appData?.equippedCars?.[pk] || "car_default";
      const specialSpec = SPECIAL_FLEET_CATALOG.find(x => x.carId === eqCarId);
      const activeSkinId = window.appData?.equippedSkins?.[pk]?.[eqCarId];
      const skinObj = (VEHICLE_SKINS_MAP[eqCarId] || []).find(s => s.skinId === activeSkinId);

      const fallbackGroup = new THREE.Group(); fallbackGroup.name = "placeholderCar";
      if (specialSpec?.isAircraft) {
        const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.65, 14), tokenMat); fuselage.rotation.x = Math.PI / 2; fuselage.position.y = 0.35;
        const wings = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.04, 0.36), accentMat); wings.position.set(0, 0.35, 0.1);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.26), accentMat); tail.position.set(0, 0.54, -0.68);
        fallbackGroup.add(fuselage, wings, tail);
      } else if (specialSpec?.isService) {
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.44, 0.55), tokenMat); cab.position.set(0, 0.38, 0.38);
        const rearBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, specialSpec.isService === "tow" ? 0.24 : 0.56, 0.92), accentMat); rearBox.position.set(0, specialSpec.isService === "tow" ? 0.28 : 0.44, -0.32);
        fallbackGroup.add(cab, rearBox);
      } else {
        const wrapTex = buildCarDecalTexture(mods.body, mods.trim, mods.decal || "none");
        const chassisMat = (mods.decal && mods.decal !== "none") ? new THREE.MeshStandardMaterial({ map: wrapTex, metalness: 0.4, roughness: 0.25 }) : tokenMat;
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.32, 1.38), chassisMat); chassis.position.y = 0.26;
        const trimStripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 1.42), accentMat); trimStripe.position.y = 0.28;
        fallbackGroup.add(chassis, trimStripe);
      }
      holder.add(fallbackGroup);

      this.loadTintedGLB(eqCarId, bodyHex, 1.35, carModel => {
        const old = holder.getObjectByName("placeholderCar"); if (old) holder.remove(old);
        holder.add(carModel);
      }, skinObj?.glb || null);

      if (!specialSpec?.isAircraft) {
        const extraW = EXTRA_WHEELS_CATALOG.find(w => w.id === mods.wheels);
        const wr = extraW ? extraW.r : 0.18, ww = extraW ? extraW.w : 0.12, wcol = extraW ? extraW.col : 0x1e293b, wem = extraW ? extraW.em : 0x000000;
        const wheelGroups = [];
        [[-0.45, 0.44], [0.45, 0.44], [-0.45, -0.44], [0.45, -0.44]].forEach(([wx, wz]) => {
          const wheelGroup = new THREE.Group();
          wheelGroup.name = "boardWheel";
          wheelGroup.position.set(wx, wr, wz);
          const wg = new THREE.CylinderGeometry(wr, wr, ww, 16); if (mods.wheels !== "hover_disc") wg.rotateZ(Math.PI / 2);
          const wm = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: wcol, emissive: wem, metalness: 0.6 }));
          wheelGroup.add(wm);
          holder.add(wheelGroup);
          wheelGroups.push(wheelGroup);
        });
        holder.userData.wheelGroups = wheelGroups;
        holder.userData.lastWheelPosition = game[pk].pos;
        holder.userData.wheelSpinVelocity = 0;
        holder.userData.hoverWheels = mods.wheels === "hover_disc";
      }

      if (mods.booster) {
        const flameHex = new THREE.Color(mods.flame || "#f97316").getHex();
        [-0.24, 0.24].forEach(bx => {
          const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.46, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8 })); pod.rotation.x = Math.PI / 2; pod.position.set(bx, 0.34, -0.74);
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.38, 10), new THREE.MeshStandardMaterial({ color: flameHex, emissive: flameHex, emissiveIntensity: 1.45 })); flame.rotation.x = -Math.PI / 2; flame.position.set(bx, 0.34, -1.06);
          holder.add(pod, flame);
        });
      }
      if (mods.underglow) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(mods.glow || mods.trim).getHex(), side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
        ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; holder.add(ring);
      }
      if (mods.spoiler) { const wing = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.22), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.7 })); wing.position.set(0, 0.58, -0.60); holder.add(wing); }
      if (mods.blower || sys.engine === "eng_hemi_v8") { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.34), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9 })); bl.position.set(0, 0.46, 0.34); holder.add(bl); }
      if (mods.roof === "crown") { const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9 })); cr.position.set(0, 0.62, 0); holder.add(cr); }
      if (mods.roof === "surf") { const sb = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 1.15), new THREE.MeshStandardMaterial({ color: 0x38bdf8 })); sb.position.set(0, 0.56, 0); holder.add(sb); }
      if (mods.shield) { const dome = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, wireframe: true })); dome.position.y = 0.12; holder.add(dome); }
      if (mods.bajaTruck) holder.scale.set(1.18, 1.28, 1.18);
      if (frozenTurns[pk] > 0) { const ice = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.95, 1.75), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.48 })); ice.position.y = 0.45; holder.add(ice); }

      this.boardGroup.add(holder);
      this.carMeshes[pk] = holder;
    };

    spawnPlayerToken("p1", -1.2);
    spawnPlayerToken("p2", 1.2);

    // Optional Pet walking beside the active player on the track
    this.petMesh = null;
    if (window.appData?.walkPetOnBoard && Array.isArray(window.appData.pets) && window.appData.pets.length) {
      const activePet = window.appData.pets[0];
      const petHolder = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), new THREE.MeshStandardMaterial({ color: activePet.species === "cat" ? 0xf59e0b : 0xb45309 }));
      body.position.y = 0.24; petHolder.add(body);
      const gl = getGLTFLoader();
      if (gl && activePet.model) {
        gl.load("./" + activePet.model, gltf => {
          while (petHolder.children.length) petHolder.remove(petHolder.children[0]);
          const m = gltf.scene.clone(), b = new THREE.Box3().setFromObject(m), s = new THREE.Vector3(); b.getSize(s);
          m.scale.setScalar(0.75 / (Math.max(s.x, s.y, s.z) || 1));
          petHolder.add(m);
        }, undefined, () => {});
      }
      this.boardGroup.add(petHolder); this.petMesh = petHolder;
    }

    const loop = () => {
      if (!game.mode) return;
      this.driverLane += (this.driverSteer - this.driverLane) * 0.14;
      ["p1", "p2"].forEach((pk, idx) => {
        const car = this.carMeshes[pk]; if (!car) return;
        const hasBooster = window.appData?.carMods?.[pk]?.booster;
        const hoverLift = hasBooster ? (0.95 + Math.sin(Date.now() * 0.006 + idx) * 0.14) : 0;
        const absolutePosition = game[pk].pos;
        const trackIndex = ((absolutePosition % 16) + 16) % 16;
        const point = getTileTrackPoint(trackIndex, pk, absolutePosition);
        const nextPoint = getTileTrackPoint(trackIndex + 1, pk, absolutePosition + 1);
        const forwardX = nextPoint.x - point.x;
        const forwardZ = nextPoint.z - point.z;
        const forwardLength = Math.hypot(forwardX, forwardZ) || 1;
        const normalX = -forwardZ / forwardLength, normalZ = forwardX / forwardLength;
        const sameTile = game.p1.pos % 16 === game.p2.pos % 16;
        const laneOffset = sameTile ? (idx === 0 ? -0.32 : 0.32) : 0;
        const steeringOffset = this.driverCam && pk === (game.turn || "p1") ? this.driverLane * 1.15 : 0;
        const nx = point.x + normalX * (laneOffset + steeringOffset);
        const nz = point.z + normalZ * (laneOffset + steeringOffset);
        const ny = getHillHeight(nx, nz) + hoverLift;
        const ax = nx + forwardX / forwardLength, az = nz + forwardZ / forwardLength, ay = getHillHeight(ax, az) + hoverLift;
        car.position.set(nx, ny, nz);
        car.lookAt(ax, ay, az);
        if (car.userData.wheelGroups) {
          const positionDelta = game[pk].pos - car.userData.lastWheelPosition;
          if (positionDelta) {
            car.userData.wheelSpinVelocity = Math.sign(positionDelta) * Math.min(0.42, Math.abs(positionDelta) * 0.07);
            car.userData.lastWheelPosition = game[pk].pos;
          }
          if (Math.abs(car.userData.wheelSpinVelocity) > 0.002) {
            car.userData.wheelGroups.forEach(wheel => {
              if (car.userData.hoverWheels) wheel.rotation.y += car.userData.wheelSpinVelocity;
              else wheel.rotation.x += car.userData.wheelSpinVelocity;
            });
            car.userData.wheelSpinVelocity *= 0.92;
          }
        }
        if (this.wheelieTimer[pk] > 0) { this.wheelieTimer[pk]--; car.rotation.x -= 0.42; }
      });

      if (this.petMesh) {
        const pk = game.turn || "p1";
        const progress = (((game[pk].pos + 0.25) % 16) / 16) * Math.PI * 2;
        const px = Math.cos(progress) * 5.75, pz = Math.sin(progress) * 5.75;
        this.petMesh.position.set(px, getHillHeight(px, pz) + 0.12 + Math.abs(Math.sin(Date.now() * 0.008)) * 0.12, pz);
        this.petMesh.lookAt(Math.cos(progress + 0.1) * 5.75, getHillHeight(px, pz) + 0.12, Math.sin(progress + 0.1) * 5.75);
      }

      if (this.tileMarkers) {
        const p1T = game.p1.pos % 16, p2T = game.p2.pos % 16;
        this.tileMarkers.forEach((tm, idx) => { tm.mesh.material.emissiveIntensity = (idx === p1T || idx === p2T) ? 1.5 : (tm.isMilestone ? 0.9 : 0.45); });
      }

      if (this.driverCam && this.carMeshes?.[game.turn || "p1"]) {
        const cObj = this.carMeshes[game.turn || "p1"];
        const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(cObj.quaternion);
        this.camera.position.copy(cObj.position).add(new THREE.Vector3(0, 0.85, 0)).addScaledVector(fwd, -0.1);
        const look = cObj.position.clone().add(new THREE.Vector3(0, 0.6, 0)).addScaledVector(fwd, 5.5);
        this.camera.lookAt(look);
      } else {
        const dist = 22 / this.cam.zoom;
        this.camera.position.set(Math.sin(this.cam.yaw) * Math.cos(this.cam.pitch) * dist, Math.sin(this.cam.pitch) * dist, Math.cos(this.cam.yaw) * Math.cos(this.cam.pitch) * dist);
        this.camera.lookAt(0, 0, 0);
      }
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(loop);
    };
    loop();
  }
});

/* =========================================================
   15. PWA INSTALL PROMPT, SERVICE WORKER & HYDRATE ALL UI
   ========================================================= */
let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); deferredInstallPrompt = e;
  const btn = document.getElementById("pwaInstallBtn"); if (btn) btn.style.display = "inline-block";
});
window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  const btn = document.getElementById("pwaInstallBtn"); if (btn) btn.style.display = "none";
  showToastBanner("📲 Installed!", "AfterHours 3D has been added to your Home Screen!");
});
(function checkIosInstallHint() {
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
  if (isIos && !isStandalone) { const btn = document.getElementById("pwaInstallBtn"); if (btn) btn.style.display = "inline-block"; }
})();
async function triggerPwaInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === "accepted") { deferredInstallPrompt = null; document.getElementById("pwaInstallBtn").style.display = "none"; }
    return;
  }
  alert("📲 Install to Your Home Screen:\n\n• iPhone / iPad (Safari): Tap the Share icon at the bottom, then 'Add to Home Screen'.\n• Android / Desktop (Chrome/Edge): Tap the browser menu (⋮) and select 'Install App'.");
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => { navigator.serviceWorker.register("./sw.js").catch(() => {}); });
}

