function purchaseStoreItem(id) {
  const it = getFullCatalog().find(x => x.id === id); if (!it) return;
  const buyer = document.getElementById("storeActiveShopper").value, cfg = getItemConfig(it);
  const mods = appData.carMods[buyer], sys = appData.carPowerSystem[buyer];

  if (it.carId && appData.unlockedCars.includes(it.carId)) { appData.equippedCars[buyer] = it.carId; saveAppData(); renderRewardsShop(); if (game.mode) Engine3D.init(); return; }
  if (it.digital && it.digital.startsWith("theme-") && appData.unlockedThemes.includes(it.digital)) { document.body.className = it.digital; appData.activeTheme = it.digital; saveAppData(); return; }
  if (it.weatherId && appData.weatherState.unlocked.includes(it.weatherId)) { setActiveWeather(it.weatherId); return; }
  if (it.decalId && appData.unlockedDecals.includes(it.decalId)) { mods.decal = it.decalId; saveAppData(); renderRewardsShop(); if (game.mode) Engine3D.init(); return; }
  if (it.wheelType && appData.unlockedWheels.includes(it.wheelType)) { mods.wheels = it.wheelType; saveAppData(); renderRewardsShop(); if (game.mode) Engine3D.init(); return; }

  if (appData.coins < cfg.cost) return alert("Need " + cfg.cost + " Love Coins!");
  if (it.perfMod === "plate") { const t = prompt("Enter up to 7 letters for your Vanity Plate:", mods.plate || "BOSS"); if (!t) return; mods.plate = t.toUpperCase().slice(0, 7); }
  if (it.slotUpgrade && sys.maxSlots >= 4) return alert("Already at maximum 4 Power-Up Slots!");

  appData.coins -= cfg.cost; appData.stats.coinsSpent = (appData.stats.coinsSpent || 0) + cfg.cost;
  if (it.cat === "cosmetics") appData.stats.modsInstalled = (appData.stats.modsInstalled || 0) + 1;
  if (it.cooldownDays) appData.cooldowns[buyer + "_" + it.id] = Date.now();

  if (it.carId) {
    appData.unlockedCars.push(it.carId); appData.equippedCars[buyer] = it.carId;
    if (it.isAircraft) mods.booster = true;
    if (it.isService === "cop" || it.isService === "fire" || it.isService === "ems") mods.strobe = true;
    if (it.isService === "tow") mods.winch = true;
  } else if (it.boardMod) { appData.boardTokenMods[buyer][it.boardMod.field] = it.boardMod.val; }
  else if (it.digital === "shield") appData.freezeShields++;
  else if (it.digital && it.digital.startsWith("theme-")) { appData.unlockedThemes.push(it.digital); document.body.className = it.digital; appData.activeTheme = it.digital; }
  else if (it.digital === "unlock_deck") { deck.push({ id: Date.now(), zone: 3, cat: "foreplay", reveal: "pass", title: "VIP Sensory Blindfold", prompt: "Blindfold your partner for 3 full minutes of slow, teasing kisses." }); localStorage.setItem("romanticDeck3D", JSON.stringify(deck)); renderCardList(); renderDeckCategoryToggles(); }
  else if (it.carMod === "spectrum") appData.carMods.spectrumUnlocked = true;
  else if (it.carMod === "booster") mods.booster = true;
  else if (it.carMod === "underglow") mods.underglow = true;
  else if (it.perfMod === "spoiler") mods.spoiler = true;
  else if (it.perfMod === "blower") mods.blower = true;
  else if (it.perfMod === "horn") mods.horn = "stadium";
  else if (it.perfMod === "nitro") mods.nitroCharges = (mods.nitroCharges || 0) + 3;
  else if (it.perfMod === "table") appData.carMods.carbonTable = !appData.carMods.carbonTable;
  else if (it.extraMod === "lights") mods.lights = true;
  else if (it.extraMod === "surf") mods.roof = "surf";
  else if (it.extraMod === "crown") mods.roof = "crown";
  else if (it.trailMod === "smoke" || it.trailMod === "hearts") mods.trail = it.trailMod;
  else if (it.trailMod === "v8") mods.v8Sound = true;
  else if (it.trailMod === "magnet") mods.coinMagnet = true;
  else if (it.bajaMod) { mods.bajaTruck = true; mods.wheels = "monster"; }
  else if (it.hydroMod) mods.hydraulics = true;
  else if (it.avatarMod) mods.avatars = true;
  else if (it.tacMod === "winch") mods.winch = true;
  else if (it.tacMod === "emp") mods.emp = true;
  else if (it.tacMod === "shield") mods.shield = true;
  else if (it.tacMod === "draft") mods.draft = true;
  else if (it.tacMod === "strobe") mods.strobe = true;
  else if (it.tacMod === "bobble") mods.bobble = true;
  else if (it.tacMod === "gps") mods.gps = true;
  else if (it.tacMod === "hover") mods.hoverSkirt = true;
  else if (it.tacMod === "exhaust") mods.dualExhaust = true;
  else if (it.crossMod === "dice") appData.crossGameMods.diceStyle = "ruby";
  else if (it.weatherId) { appData.weatherState.unlocked.push(it.weatherId); appData.weatherState.active = it.weatherId; }
  else if (it.decalId) { appData.unlockedDecals.push(it.decalId); mods.decal = it.decalId; }
  else if (it.wheelType) { appData.unlockedWheels.push(it.wheelType); mods.wheels = it.wheelType; }
  else if (it.engineId) sys.engine = it.engineId;
  else if (it.slotUpgrade) { sys.maxSlots++; sys.charges = (sys.charges || 0) + 2; }
  else if (it.puRecharge) sys.charges = (sys.charges || 0) + 3;
  else if (it.powerUpId) { if (!sys.equippedPowerUps.includes(it.powerUpId)) { if (sys.equippedPowerUps.length >= sys.maxSlots) sys.equippedPowerUps.shift(); sys.equippedPowerUps.push(it.powerUpId); } sys.charges = (sys.charges || 0) + 2; }
  else appData.wallet.unshift({ uid: Date.now(), owner: buyer, tier: it.tier, title: it.title, desc: it.desc, redeemed: false });

  playTone(860, 0.2); saveAppData(); renderRewardsShop(); updateNitroHudBadge(); updatePowerUpHudButton();
  if (game.mode) Engine3D.init();
}

function sendBlankCheckRequest() { const buyer = document.getElementById("storeActiveShopper").value, title = document.getElementById("blankCheckTitle").value.trim(), desc = document.getElementById("blankCheckDesc").value.trim(), tier = document.getElementById("blankCheckTier").value; if (!title || !desc) return alert("Enter title and description."); if (appData.coins < 45) return alert("Need 45 Love Coins."); const id = Date.now(); appData.coins -= 45; appData.blankChecks.unshift({ id, buyer, approver: buyer === "p1" ? "p2" : "p1", tier, title, desc, status: "pending" }); document.getElementById("blankCheckTitle").value = ""; document.getElementById("blankCheckDesc").value = ""; saveAppData(); renderRewardsShop(); window.sendCouponRedemptionToChat({ id, kind: "blank_check", owner: buyer, tier, title, desc }); toggleChatDrawer(true); }
function redeemWalletCoupon(uid, mode) { const c = appData.wallet.find(w => w.uid === uid); if (!c) return; let title = c.title; if (mode === "calendar") { const d = prompt("Date (YYYY-MM-DD):", new Date().toISOString().slice(0, 10)); if (!d) return; appData.calendar.push({ id: Date.now(), title: "🎟️ " + c.title, date: d, owner: c.owner, privacy: "shared" }); renderCalendar(); title += " (" + d + ")"; } c.redeemed = true; saveAppData(); renderRewardsShop(); window.sendCouponRedemptionToChat({ id: c.uid, kind: "coupon", owner: c.owner, tier: c.tier, title, desc: c.desc }); toggleChatDrawer(true); }

function buildCarDecalTexture(bodyHexStr, trimHexStr, decalId) {
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = bodyHexStr || "#fb7185"; ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = trimHexStr || "#ffffff"; ctx.strokeStyle = trimHexStr || "#ffffff"; ctx.lineWidth = 8;
  if (decalId === "racing_stripes") { ctx.fillRect(92, 0, 24, 256); ctx.fillRect(140, 0, 24, 256); }
  else if (decalId === "checkered") { for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32); }
  else if (["flames", "tribal", "shark_teeth"].includes(decalId)) { for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, i * 44); ctx.lineTo(140 + (i % 2) * 50, i * 44 + 18); ctx.lineTo(0, i * 44 + 36); ctx.fill(); } }
  else if (["hearts", "roses", "cherry_blossom"].includes(decalId)) { ctx.font = "34px sans-serif"; for (let y = 36; y < 250; y += 64) for (let x = 24; x < 240; x += 64) ctx.fillText(decalId === "hearts" ? "♥" : (decalId === "roses" ? "❀" : "✿"), x, y); }
  else if (["lightning", "circuit"].includes(decalId)) { for (let x = 32; x < 240; x += 56) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 22, 95); ctx.lineTo(x - 14, 140); ctx.lineTo(x + 18, 256); ctx.stroke(); } }
  else if (["camo_urban", "leopard", "galaxy"].includes(decalId)) { for (let i = 0; i < 24; i++) { ctx.beginPath(); ctx.arc((i * 53) % 240 + 10, (i * 97) %
240 + 10, 14 + (i % 12), 0, Math.PI * 2); ctx.fill(); } }
  else if (["carbon_weave", "cyber_grid", "diamonds"].includes(decalId)) { ctx.lineWidth = 4; for (let i = -256; i < 512; i += 28) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i + 256, 0); ctx.lineTo(i, 256); ctx.stroke(); } }
  else if (["stars", "polka"].includes(decalId)) { for (let y = 28; y < 250; y += 52) for (let x = 28; x < 250; x += 52) { ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2); ctx.fill(); } }
  else if (["tiger", "zebra", "wings"].includes(decalId)) { for (let y = 16; y < 256; y += 34) { ctx.beginPath(); ctx.moveTo(0, y); ctx.quadraticCurveTo(128, y + 24, 256, y); ctx.stroke(); } }
  else if (["rally_num", "crown_crest", "gold_leaf", "sunburst"].includes(decalId)) { ctx.beginPath(); ctx.arc(128, 128, 66, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = bodyHexStr || "#fb7185"; ctx.font = "bold 54px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(decalId === "rally_num" ? "01" : "★", 128, 130); }
  return new THREE.CanvasTexture(canvas);
}

/* Drag-to-Rotate Live 3D Showroom Turntable (.glb + Fallback) */
let turntableRenderer = null, turntableScene = null, turntableCamera = null, turntableCar = null;
function renderGarageTurntable() {
  const canvas = document.getElementById("garageTurntableCanvas");
  if (!canvas || !window.THREE_READY) return;

  const buyer = document.getElementById("storeActiveShopper")?.value || "p1";
  const mods = appData.carMods?.[buyer] || { body: "#fb7185", trim: "#fda4af" };
  const baseCarId = appData.equippedCars?.[buyer] || "car_default";
  const activeSkinId = appData.equippedSkins?.[buyer]?.[baseCarId];
  const skinObj = (VEHICLE_SKINS_MAP[baseCarId] || []).find(s => s.skinId === activeSkinId);
  const glbPath = (skinObj && skinObj.glb) ? skinObj.glb : (ASSET_MANIFEST[baseCarId]?.glb || ASSET_MANIFEST.car_default.glb);

  if (!turntableRenderer) {
    turntableRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    turntableScene = new THREE.Scene(); turntableScene.background = new THREE.Color(0x0b0509);
    turntableCamera = new THREE.PerspectiveCamera(40, (canvas.clientWidth || 500) / 190, 0.1, 50);
    turntableCamera.position.set(0, 1.45, 3.3); turntableCamera.lookAt(0, 0.35, 0);
    const light = new THREE.DirectionalLight(0xfffbeb, 1.45); light.position.set(4, 7, 5);
    turntableScene.add(new THREE.AmbientLight(0xffe4e6, 0.75), light);
    turntableScene.add(new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.45, 0.12, 32), new THREE.MeshStandardMaterial({ color: 0x2b1525, metalness: 0.7, roughness: 0.25 })));

    let isDragging = false, prevX = 0;
    canvas.style.cursor = "grab"; canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", e => { isDragging = true; prevX = e.clientX; canvas.style.cursor = "grabbing"; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", e => { if (!isDragging || !turntableCar) return; turntableCar.rotation.y += (e.clientX - prevX) * 0.015; prevX = e.clientX; });
    const endDrag = e => { isDragging = false; canvas.style.cursor = "grab"; try { canvas.releasePointerCapture(e.pointerId); } catch (err) {} };
    canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);

    const spinLoop = () => { if (turntableCar && !isDragging) turntableCar.rotation.y += 0.012; turntableRenderer.render(turntableScene, turntableCamera); requestAnimationFrame(spinLoop); };
    spinLoop();
  }

  turntableRenderer.setSize(canvas.clientWidth || 500, 190, false);
  if (turntableCar) turntableScene.remove(turntableCar);

  const showcase = new THREE.Group(), bodyHex = new THREE.Color(mods.body).getHex();
  const fallbackGroup = new THREE.Group(); fallbackGroup.name = "turntableFallback";
  const wrapTex = buildCarDecalTexture(mods.body, mods.trim, mods.decal || "none");
  const bodyMat = (mods.decal && mods.decal !== "none") ? new THREE.MeshStandardMaterial({ map: wrapTex, metalness: 0.4, roughness: 0.25 }) : new THREE.MeshStandardMaterial({ color: bodyHex, metalness: 0.45, roughness: 0.25 });
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.34, 1.48), bodyMat); chassis.position.y = 0.32;
  fallbackGroup.add(chassis); showcase.add(fallbackGroup);

  if (window.THREE && THREE.GLTFLoader && glbPath) {
    getGLTFLoader().load(glbPath, gltf => {
      const fb = showcase.getObjectByName("turntableFallback"); if (fb) showcase.remove(fb);
      const model = gltf.scene.clone(), box = new THREE.Box3().setFromObject(model), size = new THREE.Vector3();
      box.getSize(size); model.scale.setScalar(1.55 / (Math.max(size.x, size.y, size.z) || 1));
      const sb = new THREE.Box3().setFromObject(model), c = new THREE.Vector3(); sb.getCenter(c);
      model.position.set(-c.x, -sb.min.y + 0.06, -c.z);
      model.traverse(ch => { if (ch.isMesh && ch.material) { ch.material = ch.material.clone(); ch.material.color.setHex(bodyHex); } });
      showcase.add(model);
    }, undefined, () => {});
  }

  const extraW = EXTRA_WHEELS_CATALOG.find(w => w.id === mods.wheels);
  const wr = extraW ? extraW.r : 0.19, wcol = extraW ? extraW.col : 0x1e293b;
  [[-0.48, wr + 0.06, 0.46], [0.48, wr + 0.06, 0.46], [-0.48, wr + 0.06, -0.46], [0.48, wr + 0.06, -0.46]].forEach(([wx, wy, wz]) => {
    const wg = new THREE.CylinderGeometry(wr, wr, 0.14, 16); if (mods.wheels !== "hover_disc") wg.rotateZ(Math.PI / 2);
    const wm = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: wcol, metalness: 0.7 })); wm.position.set(wx, wy, wz); showcase.add(wm);
  });
  if (mods.spoiler) { const wing = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.8 })); wing.position.set(0, 0.62, -0.62); showcase.add(wing); }
  if (mods.booster) [-0.24, 0.24].forEach(bx => { const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.45, 12), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85 })); pod.rotation.x = Math.PI / 2; pod.position.set(bx, 0.38, -0.78); showcase.add(pod); });

  turntableCar = showcase; turntableScene.add(turntableCar);
  renderGarageSkinBar();
}

/* =========================================================
   9. 204-TROPHY PROGRESSION ENGINE & COUPLE RANKS
   ========================================================= */
function build204Trophies() {
  const list = [];
  const ladders = [
    { cat: "games", icon: "🎲", stat: "rolls", baseTitle: "Board Roller", unit: "rolls in 3D games", steps: [1, 5, 10, 20, 35, 50, 75, 100, 150, 250] },
    { cat: "games", icon: "🔥", stat: "nitroUses", baseTitle: "Nitro Speedster", unit: "Nitro boosts", steps: [1, 3, 5, 10, 20, 35] },
    { cat: "games", icon: "📯", stat: "horns", baseTitle: "Road Comedian", unit: "horn honks", steps: [1, 5, 15, 30, 50] },
    { cat: "games", icon: "🏆", stat: "gamesPlayed", baseTitle: "Game Night Host", unit: "3D game sessions", steps: [1, 3, 5, 10, 15, 25, 40, 60] },
    { cat: "garage", icon: "🛠️", stat: "modsInstalled", baseTitle: "Custom Shop Builder", unit: "car upgrades installed", steps: [1, 3, 5, 8, 12, 18, 25, 35, 50] },
    { cat: "garage", icon: "🎨", stat: "paintsChanged", baseTitle: "Master Auto Painter", unit: "custom paint resprays", steps: [1, 3, 5, 10, 15, 25] },
    { cat: "garage", icon: "🪙", stat: "coinsEarned", baseTitle: "Love Coin Tycoon", unit: "total Love Coins earned", steps: [100, 250, 500, 1000, 1500, 2500, 4000, 6000, 10000] },
    { cat: "garage", icon: "🛍️", stat: "coinsSpent", baseTitle: "Generous Spender", unit: "Love Coins spent in Store", steps: [50, 150, 300, 600, 1000, 2000, 3500, 5000] },
    { cat: "daily", icon: "🧭", stat: "checkIns", baseTitle: "Emotional Check-In", unit: "capacity slider updates", steps: [1, 3, 7, 14, 25, 40, 60, 100] },
    { cat: "daily", icon: "✨", stat: "blindReveals", baseTitle: "Blind-Reveal Sync", unit: "daily prompts answered", steps: [1, 3, 7, 14, 21, 30, 50, 75] },
    { cat: "daily", icon: "🫙", stat: "gratitudeNotes", baseTitle: "Gratitude Collector", unit: "notes in Gratitude Jar", steps: [1, 3, 7, 15, 25, 40, 60, 100] },
    { cat: "daily", icon: "💡", stat: "llActions", baseTitle: "Love Language Pro", unit: "micro-actions completed", steps: [1, 3, 7, 14, 25, 40, 60] },
    { cat: "daily", icon: "🌿", stat: "weeklyDone", baseTitle: "Weekly Goal Hero", unit: "weekly connections", steps: [1, 2, 3, 4], isAppField: true },
    { cat: "chat", icon: "💬", stat: "chatsSent", baseTitle: "Harmony Messenger", unit: "positive chat messages", steps: [1, 5, 15, 30, 50, 100, 200, 350] },
    { cat: "chat", icon: "💋", stat: "flirtySent", baseTitle: "Smooth Flirt", unit: "Flirty Filter messages", steps: [1, 3, 7, 15, 25, 40, 60] },
    { cat: "chat", icon: "💓", stat: "nudgesSent", baseTitle: "Quick Pulse Sender", unit: "Thinking of You pulses", steps: [1, 5, 12, 25, 50, 100] },
    { cat: "chat", icon: "⏸️", stat: "pausesTaken", baseTitle: "Cool-Headed Partner", unit: "healthy 20-min pauses", steps: [1, 2, 5, 10] },
    { cat: "chat", icon: "🕊️", stat: "repairsDone", baseTitle: "Repair Champion", unit: "post-conflict repairs", steps: [1, 2, 5, 10, 20] },
    { cat: "quizzes", icon: "🎯", stat: "quizzesDone", baseTitle: "Compatibility Explorer", unit: "couples quizzes completed", steps: [1, 3, 6, 12, 20, 35, 50] },
    { cat: "quizzes", icon: "🕵️", stat: "triviaWon", baseTitle: "Lie Detector", unit: "Two-Truths rounds solved", steps: [1, 3, 6, 12, 20] },
    { cat: "quizzes", icon: "🌙", stat: "retrosDone", baseTitle: "State of Us Historian", unit: "monthly retros saved", steps: [1, 2, 3, 6, 12] },
    { cat: "quizzes", icon: "🛋️", stat: "counselorUses", baseTitle: "Growth Mindset", unit: "counselor & analyzer runs", steps: [1, 3, 7, 15, 25] },
    { cat: "quizzes", icon: "🔐", stat: "vaultPins", baseTitle: "Agreement Keeper", unit: "Vault & Agreement entries", steps: [1, 3, 7, 15, 25] },
    { cat: "life", icon: "📅", stat: "calendarAdded", baseTitle: "Date Planner", unit: "shared calendar events", steps: [1, 3, 7, 15, 25, 40, 60] },
    { cat: "life", icon: "🛒", stat: "groceriesDone", baseTitle: "Pantry Partner", unit: "grocery items checked off", steps: [1, 5, 15, 30, 60, 100, 150] },
    { cat: "life", icon: "✅", stat: "todosDone", baseTitle: "Favor Finisher", unit: "partner to-dos completed", steps: [1, 3, 8, 15, 30, 50, 75] },
    { cat: "life", icon: "💛", stat: "choresThanked", baseTitle: "Mental Load MVP", unit: "chore thank-yous sent", steps: [1, 3, 8, 15, 25, 40] },
    { cat: "life", icon: "📸", stat: "memoriesSaved", baseTitle: "Memory Archivist", unit: "Memory Box items saved", steps: [1, 3, 7, 12, 18, 25] },
    { cat: "life", icon: "🎵", stat: "songsAdded", baseTitle: "Soundtrack DJ", unit: "songs added to Soundtrack", steps: [1, 3, 7, 12, 20, 30] }
  ];
  const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  ladders.forEach(lad => {
    lad.steps.forEach((target, idx) => {
      list.push({ id: "tr_" + lad.stat + "_" + target, cat: lad.cat, icon: lad.icon, title: lad.baseTitle + " " + (roman[idx] || (idx + 1)), desc: "Reach " + target + " " + lad.unit + ".", stat: lad.stat, target, isAppField: !!lad.isAppField, reward: Math.min(100, 10 + (idx + 1) * 5) });
    });
  });
  [
    { id: "tr_spec_explorer", icon: "🧭", cat: "daily", title: "Full Suite Explorer", desc: "Visit all 7 main tabs.", reward: 35, check: () => (appData.stats.usedTabs?.length || 0) >= 7 },
    { id: "tr_spec_boundary", icon: "💖", cat: "quizzes", title: "Mutual Spark Match", desc: "Reveal a match in Boundary Matcher.", reward: 25, check: () => Object.keys(appData.boundaries?.p1 || {}).some(k => ["yes", "maybe"].includes(appData.boundaries.p1[k]) && ["yes", "maybe"].includes(appData.boundaries.p2?.[k])) },
    { id: "tr_spec_myspace", icon: "🌟", cat: "chat", title: "Top Friend #1", desc: "Post on Our Daily Bulletin Wall.", reward: 15, check: () => (appData.mySpace?.bulletins?.length || 0) >= 2 },
    { id: "tr_spec_booster", icon: "🚀", cat: "garage", title: "Cleared for Takeoff", desc: "Equip the Hover Jet Booster Pack.", reward: 30, check: () => !!(appData.carMods?.p1?.booster || appData.carMods?.p2?.booster) },
    { id: "tr_spec_spectrum", icon: "🌈", cat: "garage", title: "Custom Paint Artist", desc: "Unlock Full Color Spectrum Studio.", reward: 30, check: () => !!appData.carMods?.spectrumUnlocked },
    { id: "tr_spec_coupon", icon: "🎟️", cat: "chat", title: "Coupon VIP", desc: "Buy or redeem a voucher.", reward: 20, check: () => (appData.wallet?.length || 0) >= 1 }
  ].forEach(s => list.push(s));
  return list.slice(0, 204);
}
const ALL_204_TROPHIES = build204Trophies();
let activeTrophyFilter = "all";

function setTrophyFilter(cat, btn) { activeTrophyFilter = cat; document.querySelectorAll("#trophyCatFilterBar .sub-pill").forEach(b => b.classList.remove("active")); if (btn) btn.classList.add("active"); renderTrophyCase(); }

function evaluateAll204Trophies() {
  if (!appData.trophies) appData.trophies = [];
  let newly = [];
  ALL_204_TROPHIES.forEach(t => {
    if (appData.trophies.includes(t.id)) return;
    const passed = typeof t.check === "function" ? t.check() : (t.stat && (t.isAppField ? (appData[t.stat] || 0) : (appData.stats[t.stat] || 0)) >= t.target);
    if (passed) { appData.trophies.push(t.id); appData.coins += t.reward; appData.stats.coinsEarned = (appData.stats.coinsEarned || 0) + t.reward; newly.push(t); }
  });
  if (appData.trophies.length >= 15 && !appData.carMods?.hoodTrophy) { appData.carMods.hoodTrophy = true; showToastBanner("🏆 15-Trophy Reward!", "Unlocked 3D Golden Hood Trophy Ornament!"); }
  if (newly.length) { playTone(960, 0.24); showToastBanner("🏆 Trophy Unlocked: " + newly[0].title, "+" + newly.reduce((a, b) => a + b.reward, 0) + " Love Coins!"); renderTrophyCase(); }
}

function renderTrophyCase() {
  const unlocked = appData.trophies || [], total = ALL_204_TROPHIES.length;
  const ranks = ["Spark Rookies", "Cozy Companions", "Date Night Regulars", "Heart Syncers", "Road Trip Partners", "Harmony Builders", "Affection Pros", "Custom Garage Duo", "Bond Architects", "Power Couple", "Legendary Lovers", "Mythic Soulmates"];
  if (document.getElementById("trophyCountBadge")) document.getElementById("trophyCountBadge").textContent = unlocked.length + "/" + total;
  if (document.getElementById("trophyProgressHeadline")) document.getElementById("trophyProgressHeadline").textContent = unlocked.length + " / " + total + " Trophies Unlocked (" + (unlocked.length * 100) + " XP)";
  if (document.getElementById("coupleRankBadge")) document.getElementById("coupleRankBadge").textContent = "Level " + (Math.floor(unlocked.length / 8) + 1) + " • " + ranks[Math.min(ranks.length - 1, Math.floor(unlocked.length / 17))];

  const closestBar = document.getElementById("closestTrophiesBar");
  if (closestBar) {
    const lockedStats = ALL_204_TROPHIES.filter(t => !unlocked.includes(t.id) && t.stat).map(t => {
      const cur = t.isAppField ? (appData[t.stat] || 0) : (appData.stats[t.stat] || 0);
      return { ...t, cur, pct: Math.min(99, Math.round((cur / t.target) * 100)) };
    }).sort((a, b) => b.pct - a.pct).slice(0, 3);
    closestBar.innerHTML = '<div style="font-size:0.74rem;color:var(--gold);font-weight:800;margin-bottom:5px;">🎯 Closest to Unlocking:</div>' +
      lockedStats.map(c => '<div style="font-size:0.76rem;margin-bottom:4px;"><div style="display:flex;justify-content:space-between;"><span>' + c.icon + ' ' + escapeHtml(c.title) + '</span><span>' + c.cur + ' / ' + c.target + ' (+' + c.reward + ' 🪙)</span></div><div style="background:#140811;height:5px;border-radius:999px;overflow:hidden;margin-top:2px;"><div style="background:var(--gold);height:100%;width:' + c.pct + '%;"></div></div></div>').join("");
  }

  const grid = document.getElementById("trophyCaseGrid");
  if (!grid) return;
  const filtered = ALL_204_TROPHIES.filter(t => {
    if (activeTrophyFilter === "all") return true;
    if (activeTrophyFilter === "unlocked") return unlocked.includes(t.id);
    return t.cat === activeTrophyFilter;
  });

  grid.innerHTML = filtered.map(t => {
    const isUnlocked = unlocked.includes(t.id);
    const curVal = t.stat ? (t.isAppField ? (appData[t.stat] || 0) : (appData.stats[t.stat] || 0)) : (isUnlocked ? 1 : 0);
    const targetVal = t.target || 1;
    return '<div class="mode-card" style="border-color:' + (isUnlocked ? 'var(--gold)' : 'var(--border)') + ';opacity:' + (isUnlocked ? '1' : '0.68') + ';padding:11px;">' +
      '<div><div style="display:flex;justify-content:space-between;align-items:center;"><span style="font-size:1.5rem;">' + (isUnlocked ? t.icon : '🔒') + '</span>' +
      '<span class="badge ' + (isUnlocked ? 'badge-z1' : 'badge-z2') + '">' + (isUnlocked ? 'Unlocked' : curVal + '/' + targetVal + ' • +' + t.reward + ' 🪙') + '</span></div>' +
      '<h3 style="margin:5px 0 3px;font-size:0.9rem;color:' + (isUnlocked ? 'var(--gold)' : 'var(--text)') + ';">' + escapeHtml(t.title) + '</h3>' +
      '<p style="font-size:0.75rem;color:var(--muted);margin:0;">' + escapeHtml(t.desc) + '</p></div></div>';
  }).join("");
}
/* =========================================================
   10. HARMONY CHAT, AI COACH, FLIRTY PREVIEW & NOTIFICATIONS
   ========================================================= */
let chatHistory = JSON.parse(localStorage.getItem("afterHoursChat")) || [
  { sender: "p1", name: "Partner 1", text: "Welcome to our private space ❤️", time: "Now", coachNote: "Positive Love-Tone Filter is active." }
];
let unreadChatCount = 0;

function saveGeminiKey() {
  const inp = document.getElementById("geminiApiKeyInput");
  const key = (inp?.value || "").trim();
  localStorage.setItem("afterHoursGeminiKey", key);
  updateApiKeyBadges();
  sendApiKeysSync();
  showToastBanner(key ? "🔑 Gemini Key Saved" : "🔑 Gemini Key Cleared", key ? "Active • synced when connected!" : "Key removed locally.");
}

function toggleApiKeyEdit(kind, showInput) {
  if (kind === "gemini") {
    const badge = document.getElementById("geminiKeyBadge"), inp = document.getElementById("geminiApiKeyInput"), btn = document.getElementById("geminiKeySaveBtn");
    if (badge) badge.style.display = showInput ? "none" : "inline-flex";
    if (inp) { inp.style.display = showInput ? "block" : "none"; if (showInput) inp.focus(); }
    if (btn) btn.style.display = showInput ? "inline-block" : "none";
  } else if (kind === "openrouter") {
    const badge = document.getElementById("orKeyBadge"), inp = document.getElementById("localAiKeyInput");
    if (badge) badge.style.display = showInput ? "none" : "inline-flex";
    if (inp) { inp.style.display = showInput ? "block" : "none"; if (showInput) inp.focus(); }
  }
}

function updateApiKeyBadges() {
  const gKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  const badge = document.getElementById("geminiKeyBadge"), inp = document.getElementById("geminiApiKeyInput"), btn = document.getElementById("geminiKeySaveBtn");
  if (badge && inp && btn) {
    if (gKey) {
      badge.style.display = "inline-flex";
      inp.style.display = "none"; btn.style.display = "none";
      inp.value = gKey;
    } else {
      badge.style.display = "none";
      inp.style.display = "block"; btn.style.display = "inline-block";
    }
  }
  const oKey = (localStorage.getItem("localAiApiKey") || "").trim();
  const oBadge = document.getElementById("orKeyBadge"), oInp = document.getElementById("localAiKeyInput");
  if (oBadge && oInp) {
    if (oKey) { oBadge.style.display = "inline-flex"; oInp.style.display = "none"; oInp.value = oKey; }
    else { oBadge.style.display = "none"; oInp.style.display = "block"; }
  }
}

function sendApiKeysSync() {
  const geminiKey = (localStorage.getItem("afterHoursGeminiKey") || "").trim();
  const openRouterKey = (localStorage.getItem("localAiApiKey") || "").trim();
  if (geminiKey || openRouterKey) {
    sendNetPacket({ type: "API_KEYS_SYNC", geminiKey, openRouterKey });
  }
}

function playChatChime() {
  try {
    if (typeof soundOn !== "undefined" && !soundOn) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const now = audioCtx.currentTime;
    [[587.33, 0, 0.14], [880, 0.11, 0.22]].forEach(([freq, delay, dur]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(freq, now + delay);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.exponentialRampToValueAtTime(0.08, now + delay + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(now + delay); o.stop(now + delay + dur + 0.02);
    });
  } catch (e) {}
}

function requestChatNotifications() {
  document.getElementById("notifToggleList").innerHTML = [
    { key: "chat", label: "💬 Chat Messages & Flirty Notes" },
    { key: "coupons", label: "🎟️ Love Coin Coupons & Blank Checks" },
    { key: "checkin", label: "🧭 Check-In, Location & Pause Alerts" }
  ].map(n => '<label class="list-row" style="cursor:pointer;"><span>' + n.label + '</span><input type="checkbox" ' + (appData.notifPrefs[n.key] !== false ? 'checked' : '') + ' onchange="appData.notifPrefs[\'' + n.key + '\']=this.checked;saveAppData();" style="width:18px;height:18px;" /></label>').join("");
  document.getElementById("notifSettingsModal").classList.add("open");
}

function enableBrowserPushPermission() {
  if ("Notification" in window) Notification.requestPermission().then(p => alert("Browser notification permission: " + p));
}

function showToastBanner(sender, body) {
  const t = document.getElementById("chatToast");
  document.getElementById("toastSender").textContent = sender;
  document.getElementById("toastBody").textContent = body;
  t.style.display = "block";
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { t.style.display = "none"; }, 4200);
}

function triggerMessageNotification(sender, text, cat = "chat") {
  if (appData.notifPrefs?.[cat] === false) return;
  showToastBanner(sender, text);
  playChatChime();
  if (navigator.vibrate) try { navigator.vibrate([120, 60, 120]); } catch (e) {}
  if (!document.getElementById("chatDrawer").classList.contains("open")) {
    unreadChatCount++;
    const b = document.getElementById("chatUnreadBadge");
    if (b) { b.textContent = unreadChatCount; b.style.display = "inline-block"; }
    const qb = document.getElementById("quickChatUnreadBadge");
    if (qb) { qb.textContent = unreadChatCount; qb.style.display = "inline-block"; }
  }
  if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
    try { new Notification(sender, { body: text }); } catch (e) {}
  }
}

function toggleChatDrawer(forceOpen) {
  const d = document.getElementById("chatDrawer");
  const open = typeof forceOpen === "boolean" ? forceOpen : !d.classList.contains("open");
  d.classList.toggle("open", open);
  if (open) {
    unreadChatCount = 0;
    const b = document.getElementById("chatUnreadBadge"); if (b) b.style.display = "none";
    const qb = document.getElementById("quickChatUnreadBadge"); if (qb) qb.style.display = "none";
    const list = document.getElementById("chatMessagesList");
    if (list) list.scrollTop = list.scrollHeight;
  }
}

function pushSystemChatMessage(senderKey, senderName, text, coachNote, cat = "chat") {
  const msgObj = { sender: senderKey, name: senderName, text, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), coachNote };
  chatHistory.push(msgObj);
  localStorage.setItem("afterHoursChat", JSON.stringify(chatHistory));
  appData.stats.chatsSent = (appData.stats.chatsSent || 0) + 1;
  renderChatMessages();
  triggerMessageNotification(senderName, text, cat);
  sendNetPacket({ type: "CHAT", payload: msgObj });
}

window.sendCouponRedemptionToChat = function(voucher) {
  const senderName = voucher.owner === "p1" ? appData.p1Name : appData.p2Name;
  const msgObj = {
    sender: voucher.owner, name: senderName,
    text: voucher.kind === "blank_check" ? "✍️ Blank Check Request: " + voucher.title : "🎟️ Redeeming Coupon: " + voucher.title,
    time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    voucher, coachNote: "Tap Approve or Suggest Another Time right on the card!"
  };
  chatHistory.push(msgObj);
  localStorage.setItem("afterHoursChat", JSON.stringify(chatHistory));
  renderChatMessages();
  triggerMessageNotification(senderName, msgObj.text, "coupons");
  sendNetPacket({ type: "CHAT", payload: msgObj });
};

function respondToChatVoucher(msgIdx, decision) {
  const m = chatHistory[msgIdx];
  if (!m || !m.voucher) return;
  if (decision === "approve") {
    m.voucher.status = "✅ Approved! Let's do it ❤️";
    const bc = appData.blankChecks.find(b => b.id === m.voucher.id);
    if (bc) bc.status = "approved";
  } else {
    const alt = prompt("Suggest a better time or gentle raincheck:", "Tonight after dinner ❤️");
    if (!alt) return;
    m.voucher.status = "🕒 Raincheck: " + alt;
  }
  localStorage.setItem("afterHoursChat", JSON.stringify(chatHistory));
  saveAppData(); renderChatMessages();
}

