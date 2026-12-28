function hydrateAllUI() {
  document.getElementById("engineStatusPill").textContent = window.THREE_READY ? "3D WebGL Ready" : "2D PNG Mode";
  document.getElementById("p1Input").value = appData.p1Name; document.getElementById("p2Input").value = appData.p2Name;
  document.getElementById("p1MentalSlider").value = appData.p1Mental; document.getElementById("p1LoveSlider").value = appData.p1Love;
  document.getElementById("p2MentalSlider").value = appData.p2Mental; document.getElementById("p2LoveSlider").value = appData.p2Love;
  document.getElementById("dailyPromptQuestion").textContent = appData.dailyPrompt;
  document.getElementById("p1LoveLang").value = appData.p1LoveLang; document.getElementById("p2LoveLang").value = appData.p2LoveLang;
  document.getElementById("p1Attachment").value = appData.p1Attachment; document.getElementById("p2Attachment").value = appData.p2Attachment;
  if (appData.activeTheme && appData.activeTheme !== "default") document.body.className = appData.activeTheme;
  const savedKey = localStorage.getItem("afterHoursGeminiKey"); if (savedKey) document.getElementById("geminiApiKeyInput").value = savedKey;
  updateApiKeyBadges();

  updateCapacitySliders(); syncPartnerNames(false); saveQuizProfiles(); showCommScript("startup");
  renderCalendar(); renderGroceries(); renderTodos(); renderForgetMeNots(); renderMemoryBox();
  renderHardTopics(); renderRetros(); renderChoreBalancer(); renderMilestones(); renderSoundtrack();
  renderChatMessages(); renderQuickChatLog(); renderCardList(); renderDeckCategoryToggles(); renderMusicEmbed();
  applyVaultPrivacyState(); applyFeatureVisibility(); evaluateAll204Trophies(); renderTrophyCase();
  ensureWeeklyCoupon();
  const hCoins = document.getElementById("homeCoinsPill"); if (hCoins) hCoins.textContent = "🪙 " + appData.coins;
  saveAppData(false);

  if (!localStorage.getItem("afterHoursWizardDone")) openWelcomeWizard();
}
/* =========================================================
   FACTORY ORIGINAL .GLB PAINT VS. CUSTOM REPAINT TOGGLE
   ========================================================= */
if (!appData.carMods.p1.useFactoryPaint) appData.carMods.p1.useFactoryPaint = true;
if (!appData.carMods.p2.useFactoryPaint) appData.carMods.p2.useFactoryPaint = true;

function restoreFactoryGlbPaint(pk) {
  appData.carMods[pk].useFactoryPaint = true;
  saveAppData();
  renderGarageTurntable();
  if (game.mode) Engine3D.init();
  showToastBanner("✨ Factory Paint Restored!", "Showing original .glb colors & chrome!");
}

// Automatically switch out of Factory Paint when a player picks a custom paint color
const _prevPaintFn = updateCustomCarPaint;
updateCustomCarPaint = function(pk, part, hexVal) {
  if (part === "body") appData.carMods[pk].useFactoryPaint = false;
  _prevPaintFn(pk, part, hexVal);
};

// Respect useFactoryPaint on the 3D Board Engine
const _prevBoardGLB = Engine3D.loadTintedGLB.bind(Engine3D);
Engine3D.loadTintedGLB = function(assetKey, tintHex, targetSize, onLoaded, customGlbPath = null) {
  const buyer = (assetKey === appData.equippedCars?.p2 && assetKey !== appData.equippedCars?.p1) ? "p2" : "p1";
  const effectiveTint = appData.carMods?.[buyer]?.useFactoryPaint ? null : tintHex;
  _prevBoardGLB(assetKey, effectiveTint, targetSize, onLoaded, customGlbPath);
};

// Respect useFactoryPaint on the 3D Garage Turntable & add the Factory Paint button
const _prevTurntableFactory = renderGarageTurntable;
renderGarageTurntable = function() {
  const buyer = document.getElementById("storeActiveShopper")?.value || "p1";
  const savedBody = appData.carMods[buyer].body;
  if (appData.carMods[buyer].useFactoryPaint) appData.carMods[buyer].body = "#ffffff";
  _prevTurntableFactory();
  appData.carMods[buyer].body = savedBody;

  const bar = document.getElementById("garageSkinSelectorBar");
  if (bar && !bar.querySelector("#factoryPaintBtn")) {
    const btn = document.createElement("button");
    btn.id = "factoryPaintBtn";
    btn.className = "btn btn-secondary";
    btn.style.cssText = "padding:4px 9px; font-size:0.74rem; margin-left:auto;";
    btn.textContent = "✨ Factory .glb Paint";
    btn.onclick = () => restoreFactoryGlbPaint(document.getElementById("storeActiveShopper")?.value || "p1");
    bar.appendChild(btn);
  }
};

/* =========================================================
   16. DYNAMIC ASSET MAP, QUICK CHAT DOCK, 7-DAY HEART-PUNCH
       COUPON, SHARED PETS & FULLSCREEN 3D HOME HUB
   ========================================================= */
window.ASSET_MAP = { models: [], textures: [] };

async function loadAssetMap() {
  try {
    const res = await fetch("./asset_map.json");
    if (res.ok) {
      window.ASSET_MAP = await res.json();
    }
  } catch (e) {}
  return window.ASSET_MAP;
}

function getAssetModels(cat) {
  return (window.ASSET_MAP?.models || []).filter(m => m.category === cat);
}
function getAssetTextures(catPrefix) {
  return (window.ASSET_MAP?.textures || []).filter(t => t.category === catPrefix || t.category.indexOf(catPrefix + "/") === 0);
}
function buildAssetUrl(relPath) {
  if (!relPath) return "";
  return "./" + String(relPath).replace(/^\.?\//, "");
}

/* --- Floating Quick Chat Dock + SMS + share_target --- */
function toggleQuickChatDock(forceMinimized) {
  const dock = document.getElementById("quickChatDock");
  if (!dock) return;
  const min = typeof forceMinimized === "boolean" ? forceMinimized : !dock.classList.contains("minimized");
  dock.classList.toggle("minimized", min);
  const ic = document.getElementById("qchatToggleIcon"); if (ic) ic.textContent = min ? "＋" : "−";
  if (!min) {
    unreadChatCount = 0;
    const b = document.getElementById("chatUnreadBadge"); if (b) b.style.display = "none";
    const qb = document.getElementById("quickChatUnreadBadge"); if (qb) qb.style.display = "none";
    renderQuickChatLog();
  }
}

function renderQuickChatLog() {
  const log = document.getElementById("quickChatLog");
  if (!log) return;
  log.innerHTML = chatHistory.slice(-12).map(m =>
    '<div class="qchat-msg ' + (m.sender === "p2" ? "p2" : "p1") + '">' +
    '<div style="font-size:0.65rem;color:var(--gold);font-weight:800;">' + escapeHtml(m.name || m.sender) + ' • ' + escapeHtml(m.time || "") + '</div>' +
    '<div>' + escapeHtml(m.text || "") + '</div></div>'
  ).join("");
  log.scrollTop = log.scrollHeight;
}

function sendQuickChatMessage(alsoSms) {
  const inp = document.getElementById("quickChatInput");
  const raw = (inp?.value || "").trim();
  if (!raw) return;
  const senderKey = (typeof NetSync !== "undefined" && NetSync.role === "guest") ? "p2" : (document.getElementById("chatSenderSelect")?.value || "p1");
  const senderName = senderKey === "p1" ? appData.p1Name : appData.p2Name;
  inp.value = "";
  appData.coins += 5; saveAppData(true);
  pushSystemChatMessage(senderKey, senderName, raw, alsoSms ? "Sent to App & SMS (+5 🪙)" : "Quick Chat (+5 🪙)", "chat");
  if (alsoSms) {
    const smsHref = "sms:" + "?&body=" + encodeURIComponent(senderName + ": " + raw);
    try { window.open(smsHref, "_self"); } catch (e) {}
  }
}

(function checkIncomingShareTarget() {
  try {
    const sp = new URLSearchParams(window.location.search);
    const shared = [sp.get("share_title"), sp.get("share_text"), sp.get("share_url")].filter(Boolean).join(" — ");
    if (shared) {
      setTimeout(() => {
        toggleQuickChatDock(false);
        const inp = document.getElementById("quickChatInput");
        if (inp) inp.value = shared;
        showToastBanner("📲 Shared to Quick Chat", "Review and tap Send!");
      }, 600);
    }
  } catch (e) {}
})();

/* --- 7-Day Randomly Generated Challenge & Heart-Punch Romance Coupon --- */
const COUPON_SOLO_POOL = [
  { title: "Secret Compliment Note", desc: "Hide or text one specific thing you admire about your partner's personality today." },
  { title: "Favorite Snack Surprise", desc: "Grab or prep your partner's favorite snack/drink without being asked." },
  { title: "Phone-Free Greeting", desc: "Put your phone down completely and greet your partner with a 20-second hug." },
  { title: "Chore Relief Gift", desc: "Quietly take over one small chore your partner usually handles today." },
  { title: "Memory Photo Drop", desc: "Upload a favorite photo of you two into a Living Room 3D wall frame." },
  { title: "Voice Note Flirt", desc: "Send a warm 15-second voice note or flirty text during the middle of the day." },
  { title: "Playlist Addition", desc: "Add one song that reminds you of your partner to Our Soundtrack wall." },
  { title: "Love Coin Check-In", desc: "Complete your Mental & Love Battery sliders and write one gratitude note." }
];
const COUPON_TOGETHER_POOL = [
  { title: "10-Min Shoulder Rub Trade", desc: "Trade 5-minute unhurried neck & shoulder massages with soft music playing." },
  { title: "Living Room Card Flip", desc: "Tap the 3D coffee table deck and complete 2 cards together face-to-face." },
  { title: "Slow Dance in Kitchen", desc: "Play one slow song tonight and dance together for the full track." },
  { title: "Track Walk with Pet", desc: "Launch any 3D board with your pet toggled ON and roll 5 turns together." },
  { title: "Stargaze or Sunset Chat", desc: "Spend 15 minutes outside or by a window sharing one dream for next year." },
  { title: "Two-Minute Eye Gaze", desc: "Sit close, hold hands, and keep warm eye contact for 2 uninterrupted minutes." },
  { title: "Cozy Dessert Date", desc: "Share one sweet treat tonight with zero screens on the table." },
  { title: "Fireplace Truth & Dare", desc: "Toggle the 3D fireplace glow and complete the surprise card together." }
];

function ensureWeeklyCoupon() {
  if (!appData.weeklyCoupon || !Array.isArray(appData.weeklyCoupon.days) || appData.weeklyCoupon.days.length !== 7) {
    generateNewWeeklyCoupon(false);
  }
}

function generateNewWeeklyCoupon(notify) {
  const shuffle = arr => arr.slice().sort(() => Math.random() - 0.5);
  const solos = shuffle(COUPON_SOLO_POOL);
  const togethers = shuffle(COUPON_TOGETHER_POOL);
  let si = 0, ti = 0;
  const days = [];
  for (let d = 1; d <= 7; d++) {
    const isTogether = Math.random() > 0.45;
    const src = isTogether ? togethers[ti++ % togethers.length] : solos[si++ % solos.length];
    days.push({
      day: d,
      mode: isTogether ? "together" : "solo",
      title: src.title,
      desc: src.desc,
      reward: isTogether ? 25 : 15,
      done: false,
      p1Done: false,
      p2Done: false,
      punchedAt: null
    });
  }
  appData.weeklyCoupon = {
    id: Date.now(),
    createdAt: new Date().toLocaleDateString(),
    days,
    bonusClaimed: false
  };
  saveAppData(true);
  if (notify) {
    renderWeeklyCouponModal();
    showToastBanner("🎟️ New 7-Day Coupon!", "Fresh random Solo & Together challenges ready!");
  }
}

function spawnHeartSparkles(el) {
  try {
    const r = el ? el.getBoundingClientRect() : { left: window.innerWidth / 2, top: window.innerHeight / 2, width: 0, height: 0 };
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const cols = ["#fb7185", "#fbbf24", "#fda4af", "#38bdf8", "#f472b6"];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 48 + Math.random() * 58;
      const dot = document.createElement("div");
      dot.className = "coupon-spark";
      dot.style.left = cx + "px"; dot.style.top = cy + "px";
      dot.style.background = cols[i % cols.length];
      dot.style.setProperty("--dx", Math.cos(ang) * dist + "px");
      dot.style.setProperty("--dy", Math.sin(ang) * dist + "px");
      document.body.appendChild(dot);
      setTimeout(() => dot.remove(), 800);
    }
  } catch (e) {}
}

function completeCouponDay(dayIndex, who) {
  ensureWeeklyCoupon();
  const item = appData.weeklyCoupon.days[dayIndex];
  if (!item || item.done) return;
  if (item.mode === "together") {
    if (who === "p1") item.p1Done = true;
    else if (who === "p2") item.p2Done = true;
    else { item.p1Done = true; item.p2Done = true; }
    if (item.p1Done && item.p2Done) {
      item.done = true; item.punchedAt = new Date().toLocaleDateString();
      awardCoins(item.reward, "Punched Day " + item.day + " Heart Coupon! ❤️");
      playChatChime(); if (navigator.vibrate) try { navigator.vibrate([80, 40, 140]); } catch (e) {}
    } else {
      saveAppData(true);
      showToastBanner("💕 Halfway There!", "Waiting for your partner to check off Day " + item.day + "!");
    }
  } else {
    item.done = true; item.p1Done = true; item.punchedAt = new Date().toLocaleDateString();
    awardCoins(item.reward, "Punched Day " + item.day + " Heart Coupon! ❤️");
    playChatChime(); if (navigator.vibrate) try { navigator.vibrate([80, 40, 120]); } catch (e) {}
  }
  const slotEl = document.getElementById("couponSlot_" + dayIndex);
  renderWeeklyCouponModal();
  if (item.done) setTimeout(() => spawnHeartSparkles(document.getElementById("couponSlot_" + dayIndex) || slotEl), 40);
}

function claimWeeklyCouponBonus() {
  ensureWeeklyCoupon();
  const punchedCount = appData.weeklyCoupon.days.filter(d => d.done).length;
  if (punchedCount < 7 || appData.weeklyCoupon.bonusClaimed) return;
  appData.weeklyCoupon.bonusClaimed = true;
  appData.wallet.unshift({
    uid: Date.now(), kind: "coupon", owner: "p1",
    title: "🎟️ Grand 7-Heart Romance Coupon",
    desc: "All 7 daily challenges completed! Redeem for a full dream date night chosen together!",
    tier: "Spicy"
  });
  awardCoins(100, "7-Day Romance Coupon JACKPOT! +100 🪙");
  spawnHeartSparkles(document.getElementById("couponBonusBtn"));
  renderWeeklyCouponModal();
}

function openWeeklyCouponModal() {
  ensureWeeklyCoupon();
  renderWeeklyCouponModal();
  document.getElementById("weeklyCouponModal").classList.add("open");
}

function renderWeeklyCouponModal() {
  ensureWeeklyCoupon();
  const box = document.getElementById("weeklyCouponContainer"); if (!box) return;
  const days = appData.weeklyCoupon.days;
  const punched = days.filter(d => d.done).length;
  const heartSvg = '<svg class="heart-punch-hole" viewBox="0 0 64 64"><path d="M32 56s-22-13.5-22-30C10 17 17 10 24.5 10c4.2 0 6.5 2.4 7.5 4.8C33 12.4 35.3 10 39.5 10 47 10 54 17 54 26c0 16.5-22 30-22 30z" fill="#090408" stroke="#fb7185" stroke-width="3.5"/></svg>';
  box.innerHTML =
    '<div class="coupon-ticket">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
        '<div><strong style="color:var(--gold);font-size:1rem;">💖 ' + escapeHtml(appData.p1Name) + ' &amp; ' + escapeHtml(appData.p2Name) + ' — 7-Heart Punch Pass</strong>' +
        '<div style="font-size:0.75rem;color:var(--muted);">Issued ' + escapeHtml(appData.weeklyCoupon.createdAt || "Today") + ' • ' + punched + ' / 7 Hearts Punched</div></div>' +
        '<span class="pill" style="font-size:0.8rem;">' + (punched === 7 ? "🏆 COMPLETE!" : ("❤️ " + punched + "/7")) + '</span>' +
      '</div>' +
      '<div class="meter-bar" style="margin-top:8px;"><div class="meter-fill" style="width:' + Math.round((punched / 7) * 100) + '%;background:linear-gradient(90deg,#fb7185,#fbbf24);"></div></div>' +
      '<div class="coupon-grid">' +
        days.map((d, idx) =>
          '<div id="couponSlot_' + idx + '" class="coupon-slot ' + (d.done ? "punched" : "") + '">' +
            heartSvg +
            '<div class="coupon-slot-content">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:4px;margin-bottom:4px;">' +
                '<strong style="color:var(--gold);font-size:0.76rem;">DAY ' + d.day + '</strong>' +
                '<span class="tier-badge ' + (d.mode === "together" ? "tier-spicy" : "tier-sweet") + '">' + (d.mode === "together" ? "👫 Both" : "✨ Solo") + '</span>' +
              '</div>' +
              '<strong style="font-size:0.8rem;display:block;margin-bottom:3px;">' + escapeHtml(d.title) + '</strong>' +
              '<div style="font-size:0.7rem;color:var(--muted);line-height:1.3;">' + escapeHtml(d.desc) + '</div>' +
            '</div>' +
            '<div style="margin-top:8px;position:relative;z-index:2;">' +
              (d.done
                ? '<div style="font-size:0.7rem;font-weight:800;color:#fda4af;text-align:center;">❤️ Punched! (+' + d.reward + ' 🪙)</div>'
                : (d.mode === "together"
                    ? '<div style="display:flex;gap:4px;">' +
                        '<button class="btn ' + (d.p1Done ? "btn-gold" : "btn-secondary") + '" style="flex:1;padding:4px 5px;font-size:0.66rem;" onclick="completeCouponDay(' + idx + ',\'p1\')">' + (d.p1Done ? "✓ P1" : "P1 Done") + '</button>' +
                        '<button class="btn ' + (d.p2Done ? "btn-gold" : "btn-secondary") + '" style="flex:1;padding:4px 5px;font-size:0.66rem;" onclick="completeCouponDay(' + idx + ',\'p2\')">' + (d.p2Done ? "✓ P2" : "P2 Done") + '</button>' +
                      '</div>'
                    : '<button class="btn" style="width:100%;padding:5px;font-size:0.7rem;" onclick="completeCouponDay(' + idx + ',\'self\')">❤️ Punch Heart (+' + d.reward + ' 🪙)</button>')) +
            '</div>' +
          '</div>'
        ).join("") +
      '</div>' +
      '<div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;border-top:1px dashed rgba(251,191,36,0.4);padding-top:10px;">' +
        '<div style="font-size:0.76rem;color:#fde68a;"><strong>Grand Prize:</strong> +100 Love Coins &amp; Dream Date Night Coupon in your Wallet!</div>' +
        '<button id="couponBonusBtn" class="btn btn-gold" ' + (punched === 7 && !appData.weeklyCoupon.bonusClaimed ? "" : "disabled") + ' onclick="claimWeeklyCouponBonus()">' + (appData.weeklyCoupon.bonusClaimed ? "✅ Claimed!" : "🎁 Claim Grand Coupon") + '</button>' +
      '</div>' +
    '</div>';
}

/* --- Shared 3D Pet System --- */
function openPetAdoptionModal(forceOpen = false) {
  if (!forceOpen && ((Array.isArray(appData.pets) && appData.pets.length > 0) || localStorage.getItem("afterHoursWizardDone") === "true")) return;
  document.getElementById("petAdoptionModal").classList.add("open");
}

function adoptStarterPet() {
  const sp = document.querySelector('input[name="starterSpecies"]:checked')?.value || "cat";
  const name = (document.getElementById("adoptPetNameInput")?.value || "").trim() || (sp === "cat" ? "Mochi" : "Cooper");
  if (!Array.isArray(appData.pets)) appData.pets = [];
  appData.pets.push({
    id: Date.now(),
    species: sp,
    name,
    model: sp === "cat" ? "models/pets/starter_cat.glb" : "models/pets/starter_dog.glb",
    hunger: 85,
    cleanliness: 85,
    accessory: null
  });
  localStorage.setItem("afterHoursWizardDone", "true");
  saveAppData(true);
  document.getElementById("petAdoptionModal").classList.remove("open");
  showToastBanner("🐾 Welcome " + name + "!", "Adopted into your Home's Pet Corner!");
  if (window.Home3D && Home3D.refreshPets) Home3D.refreshPets();
  if (window.Home3D && Home3D.activeDrawer === "pet") Home3D.openDrawer("pet");
}

function buyExtraPetOrSkin(modelPath, label, cost, isSkin) {
  if (appData.coins < cost) return alert("Need " + cost + " Love Coins!");
  appData.coins -= cost;
  if (!Array.isArray(appData.pets)) appData.pets = [];
  if (isSkin && appData.pets.length) {
    appData.pets[0].model = modelPath;
    showToastBanner("✨ Pet Skin Equipped!", label);
  } else {
    appData.pets.push({
      id: Date.now(), species: /cat/i.test(modelPath) ? "cat" : "dog",
      name: label, model: modelPath, hunger: 90, cleanliness: 90, accessory: null
    });
    showToastBanner("🐾 Adopted!", label + " joined your Pet Corner!");
  }
  saveAppData(true);
  if (window.Home3D) { Home3D.refreshPets(); Home3D.openDrawer("pet"); }
}

function showHome3DHub(show) {
  const el = document.getElementById("home3DHub");
  if (!el) return;
  el.classList.toggle("hidden", !show);
  if (window.Home3D) { window.Home3D.paused = !show; if (show) Home3D.init(); }
}

/* --- Fullscreen 3D Home & Attached Garage Hub Engine --- */
const HOME_ROOMS = {
  living:  { pos: [0, 3.8, 7.6], look: [0, 1.0, 0], label: "Living Room — Tap Coffee Table, Card Stacks, Die, Wall Frames or Fireplace" },
  bedroom: { pos: [-7.4, 3.4, 4.6], look: [-7.4, 1.1, -1.6], label: "Bedroom — Tap Vanity Mirror / Closet for Sim Wardrobe" },
  garage:  { pos: [8.2, 3.1, 6.8], look: [8.2, 0.8, -0.5], label: "Attached Garage — Tap a Parked Car to Customize!" },
  pet:     { pos: [-2.6, 2.2, 4.9], look: [-3.4, 0.5, 1.4], label: "Pet Corner — Feed, Bathe, Dress Up or Walk Your Pet on Any Track!" }
};

function ensureHomeState() {
  if (!appData.homeState) {
    appData.homeState = {
      fireOn: true,
      wallColor: "#2d1527",
      floorColor: "#3b2318",
      wallTex: "",
      floorTex: "",
      frames: [null, null],
      furniture: [],
      simVisible: { p1: true, p2: true },
      simStyle: {
        p1: { skin: "#f1c27d", hair: "#4b2e2a", outfit: "#fb7185", finish: "silk" },
        p2: { skin: "#d8a273", hair: "#1f2937", outfit: "#38bdf8", finish: "velvet" }
      }
    };
  }
  if (!Array.isArray(appData.pets)) appData.pets = [];
  return appData.homeState;
}

const Home3D = {
  initialized: false,
  scene: null, camera: null, renderer: null,
  camTargetPos: null, camTargetLook: null, currentLook: null,
  interactables: [], activeDrawer: null, decorMode: false, selectedDecorModel: null,
  cars: { p1: null, p2: null }, sims: { p1: null, p2: null }, petGroup: null,
  frameMeshes: [], fireLight: null, fireMesh: null, dieMesh: null, dieAnim: null,
  cardStacks: {}, decorGrid: null, decorGroup: null, tabletopBoard: null,

  init() {
    const c = document.getElementById("home3DCanvas");
    if (!c || !window.THREE_READY) return;
    ensureHomeState();
    if (this.initialized) { this.resize(); this.syncVisuals(); return; }
    this.initialized = true;

    this.renderer = new THREE.WebGLRenderer({ canvas: c, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x120812);
    this.scene.fog = new THREE.FogExp2(0x120812, 0.022);

    this.camera = new THREE.PerspectiveCamera(48, (c.clientWidth || window.innerWidth) / (c.clientHeight || window.innerHeight), 0.1, 120);
    this.camTargetPos = new THREE.Vector3(...HOME_ROOMS.living.pos);
    this.camTargetLook = new THREE.Vector3(...HOME_ROOMS.living.look);
    this.currentLook = this.camTargetLook.clone();
    this.camera.position.copy(this.camTargetPos);

    this.resize();
    window.addEventListener("resize", () => this.resize());

    // Lighting
    const hemi = new THREE.HemisphereLight(0xffe4e6, 0x1e1b4b, 0.85);
    const key = new THREE.DirectionalLight(0xfffbeb, 1.05); key.position.set(8, 12, 10);
    this.fireLight = new THREE.PointLight(0xf97316, 1.8, 12); this.fireLight.position.set(0, 1.1, -4.1);
    this.scene.add(hemi, key, this.fireLight);

    this.buildRooms();
    this.buildTabletop();
    this.buildGarageCars();
    this.buildSims();
    this.refreshPets();
    this.rebuildDecorFurniture();
    this.bindInteractions(c);

    const tick = () => {
      requestAnimationFrame(tick);
      if (document.getElementById("home3DHub")?.classList.contains("hidden")) return;
      this.camera.position.lerp(this.camTargetPos, 0.08);
      this.currentLook.lerp(this.camTargetLook, 0.08);
      this.camera.lookAt(this.currentLook);

      if (this.fireMesh && ensureHomeState().fireOn) {
        const t = Date.now() * 0.008;
        this.fireMesh.scale.set(1 + Math.sin(t) * 0.1, 1 + Math.cos(t * 1.4) * 0.16, 1);
        this.fireLight.intensity = 1.65 + Math.sin(t * 1.9) * 0.35;
      }
      if (this.petGroup) {
        this.petGroup.position.y = Math.abs(Math.sin(Date.now() * 0.0035)) * 0.05;
      }
      if (this.dieAnim && this.dieMesh) {
        this.dieAnim.t += 0.04;
        const p = Math.min(1, this.dieAnim.t);
        this.dieMesh.position.y = 0.68 + Math.sin(p * Math.PI) * 0.72 * (1 - p * 0.45);
        this.dieMesh.position.x = this.dieAnim.startX + (this.dieAnim.endX - this.dieAnim.startX) * p;
        if (p < 1) {
          this.dieMesh.rotation.x += 0.34;
          this.dieMesh.rotation.y += 0.27;
        } else {
          this.dieMesh.rotation.set(...this.dieAnim.targetRot);
          this.dieMesh.position.y = 0.68;
          this.dieAnim = null;
        }
      }
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  },

  resize() {
    if (!this.renderer || !this.camera) return;
    const c = document.getElementById("home3DCanvas");
    const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  },

  tag(obj, zone, extra = {}) {
    obj.userData.zone = zone;
    Object.assign(obj.userData, extra);
    obj.traverse(ch => { if (ch.isMesh) { ch.userData.zone = zone; Object.assign(ch.userData, extra); } });
    this.interactables.push(obj);
    return obj;
  },

  buildRooms() {
    const hs = ensureHomeState();
    this.floorMat = new THREE.MeshStandardMaterial({ color: hs.floorColor || 0x3b2318, roughness: 0.78 });
    this.wallMat = new THREE.MeshStandardMaterial({ color: hs.wallColor || 0x2d1527, roughness: 0.85 });

    // Main House Floor (Living + Bedroom) + Garage Floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 10), this.floorMat);
    floor.position.set(-2, -0.1, 0); floor.name = "homeFloor";
    const gFloor = new THREE.Mesh(new THREE.BoxGeometry(8, 0.2, 10), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.65 }));
    gFloor.position.set(8.2, -0.1, 0);
    // Back Wall & Dividers
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 4.4, 0.25), this.wallMat);
    backWall.position.set(2.2, 2.2, -4.9);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 4.4, 10), this.wallMat);
    leftWall.position.set(-12, 2.2, 0);
    const garageDivider = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.4, 5.5), this.wallMat);
    garageDivider.position.set(4.3, 2.2, -2.1);
    const garageDoor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.1, 0.18), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4 }));
    garageDoor.position.set(8.2, 1.55, -4.7);
    this.scene.add(floor, gFloor, backWall, leftWall, garageDivider, garageDoor);

    // 10x10 Decor Grid Helper (visible only in Decorate mode)
    this.decorGrid = new THREE.GridHelper(10, 10, 0xfbbf24, 0xfb7185);
    this.decorGrid.position.set(0, 0.02, 0.4);
    this.decorGrid.visible = false;
    this.scene.add(this.decorGrid);
    this.decorGroup = new THREE.Group();
    this.scene.add(this.decorGroup);

    // Rug under coffee table
    const rug = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.04, 3.8), new THREE.MeshStandardMaterial({ color: 0x4c1d3d, roughness: 0.95 }));
    rug.position.set(0, 0.02, 0.2); this.scene.add(rug);

    // Fireplace on Living Room back wall
    const fp = new THREE.Group();
    fp.add(new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 0.7), new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.8 })));
    const mantle = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.16, 0.85), new THREE.MeshStandardMaterial({ color: 0x5c3a21 })); mantle.position.y = 0.96; fp.add(mantle);
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.9, 0.5), new THREE.MeshBasicMaterial({ color: 0x090408 })); hearth.position.set(0, -0.25, 0.18); fp.add(hearth);
    this.fireMesh = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.65, 10), new THREE.MeshBasicMaterial({ color: 0xf97316 }));
    this.fireMesh.position.set(0, -0.22, 0.24); fp.add(this.fireMesh);
    fp.position.set(0, 0.9, -4.45);
    this.scene.add(this.tag(fp, "fireplace"));

    // Two Living Room Wall Photo Frames
    this.frameMeshes = [];
    [-2.5, 2.5].forEach((fx, idx) => {
      const fGroup = new THREE.Group();
      const border = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.05, 0.08), new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7 }));
      const canvasMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.86), new THREE.MeshBasicMaterial({ color: idx === 0 ? 0x3b162e : 0x1e293b }));
      canvasMesh.position.z = 0.05;
      fGroup.add(border, canvasMesh);
      fGroup.position.set(fx, 2.35, -4.72);
      this.frameMeshes.push(canvasMesh);
      this.scene.add(this.tag(fGroup, "frame", { frameIdx: idx }));
    });

    // Sofa (loads modern_sofa.glb with procedural fallback)
    const sofaHolder = new THREE.Group();
    sofaHolder.position.set(0, 0, -2.0);
    const sofaFb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 0.95), new THREE.MeshStandardMaterial({ color: 0xbe185d }));
    sofaFb.position.y = 0.35; sofaHolder.add(sofaFb);
    this.scene.add(sofaHolder);
    const gl = getGLTFLoader();
    if (gl) {
      gl.load("./models/household_items/modern_sofa.glb", gltf => {
        sofaHolder.remove(sofaFb);
        const m = gltf.scene.clone(); m.scale.setScalar(1.25); sofaHolder.add(m);
      }, undefined, () => {});
    }

    // Bedroom: Queen Bed + Vanity Mirror (tap for Wardrobe!)
    const bedHolder = new THREE.Group(); bedHolder.position.set(-8.6, 0, -2.6);
    const bedFb = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.65, 2.3), new THREE.MeshStandardMaterial({ color: 0x881337 })); bedFb.position.y = 0.33; bedHolder.add(bedFb);
    this.scene.add(bedHolder);
    const vanityHolder = new THREE.Group(); vanityHolder.position.set(-5.7, 0, -3.9);
    const vanFb = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.6), new THREE.MeshStandardMaterial({ color: 0xfdf2f8 })); vanFb.position.y = 0.75; vanityHolder.add(vanFb);
    this.scene.add(this.tag(vanityHolder, "wardrobe"));
    if (gl) {
      gl.load("./models/household_items/queen_bed.glb", gltf => { bedHolder.remove(bedFb); bedHolder.add(gltf.scene.clone()); }, undefined, () => {});
      gl.load("./models/household_items/vanity_mirror.glb", gltf => { vanityHolder.remove(vanFb); vanityHolder.add(gltf.scene.clone()); }, undefined, () => {});
    }

    // Pet Corner Mat
    const petMat = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.35, 0.06, 24), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.9 }));
    petMat.position.set(-3.4, 0.03, 1.4);
    this.scene.add(this.tag(petMat, "pet"));

    // Label sprites above key rooms
    [["🎲 Games / Cards / Die", 0, 1.35, 0.2], ["💄 Wardrobe", -5.7, 2.1, -3.9], ["🏎️ Garage", 8.2, 2.1, -0.5], ["🐾 Pet Corner", -3.4, 1.3, 1.4]].forEach(([txt, x, y, z]) => {
      const sp = this.makeLabelSprite(txt); sp.position.set(x, y, z); this.scene.add(sp);
    });
  },

  makeLabelSprite(text, bg = "rgba(18,8,15,0.85)", fg = "#fde68a") {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = bg; ctx.fillRect(4, 8, 248, 48);
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 3; ctx.strokeRect(4, 8, 248, 48);
    ctx.fillStyle = fg; ctx.font = "bold 20px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 32);
    const mat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true });
    const sp = new THREE.Sprite(mat); sp.scale.set(1.5, 0.38, 1);
    return sp;
  },

  makeDieFaceTexture(n) {
    const cv = document.createElement("canvas"); cv.width = 128; cv.height = 128;
    const ctx = cv.getContext("2d");
    ctx.fillStyle = "#fdf2f8"; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = (n === 1 || n === 6) ? "#e11d48" : "#1f2937";
    const pips = {
      1: [[64, 64]], 2: [[34, 34], [94, 94]], 3: [[34, 34], [64, 64], [94, 94]],
      4: [[34, 34], [94, 34], [34, 94], [94, 94]], 5: [[34, 34], [94, 34], [64, 64], [34, 94], [94, 94]],
      6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]]
    }[n] || [[64, 64]];
    pips.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill(); });
    return new THREE.CanvasTexture(cv);
  },

  buildTabletop() {
    const tbl = new THREE.Group(); tbl.position.set(0, 0, 0.2);
    const fb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.56, 1.4), new THREE.MeshStandardMaterial({ color: 0x5c3a21 }));
    fb.position.y = 0.28; tbl.add(fb);
    this.scene.add(this.tag(tbl, "table"));
    const gl = getGLTFLoader();
    if (gl) {
      gl.load("./models/household_items/coffee_table.glb", gltf => {
        tbl.remove(fb);
        const m = gltf.scene.clone(); m.scale.set(1.85, 1.15, 1.75); tbl.add(m);
      }, undefined, () => {});
    }

    // 4 Color-Coded 3D Card Stacks on Coffee Table
    const stacks = [
      { id: "romantic", label: "Romantic", color: 0xfb7185, x: -0.92 },
      { id: "spicy",    label: "Spicy",    color: 0xe11d48, x: -0.34 },
      { id: "dare",     label: "Dare",     color: 0xf59e0b, x: 0.24 },
      { id: "deep",     label: "Deep Talk",color: 0x38bdf8, x: 0.82 }
    ];
    stacks.forEach(st => {
      const sg = new THREE.Group(); sg.position.set(st.x, 0.58, -0.05);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.58), new THREE.MeshStandardMaterial({ color: st.color }));
      base.position.y = 0.07;
      const topCard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.58), new THREE.MeshStandardMaterial({ color: 0xfdf2f8, emissive: st.color, emissiveIntensity: 0.25 }));
      topCard.position.y = 0.16;
      const lbl = this.makeLabelSprite(st.label, "rgba(18,8,15,0.88)", "#ffffff"); lbl.scale.set(0.68, 0.19, 1); lbl.position.y = 0.34;
      sg.add(base, topCard, lbl);
      sg.userData.topCard = topCard;
      this.cardStacks[st.id] = sg;
      this.scene.add(this.tag(sg, "cardstack", { stackCat: st.id }));
    });

    // 3D Pip-Textured Die (CanvasTexture faces 1..6)
    const mats = [1, 2, 3, 4, 5, 6].map(n => new THREE.MeshStandardMaterial({ map: this.makeDieFaceTexture(n) }));
    this.dieMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), mats);
    this.dieMesh.position.set(0, 0.68, 0.45);
    this.scene.add(this.tag(this.dieMesh, "die"));
  },

  animateCardFlip(stackCat, cardObj, broadcast = true) {
    const sg = this.cardStacks[stackCat];
    const tc = sg?.userData?.topCard;
    if (tc) {
      let t = 0;
      const startY = tc.position.y;
      const anim = () => {
        t += 0.06;
        if (t <= 1) {
          tc.position.y = startY + Math.sin(t * Math.PI) * 0.45;
          tc.rotation.x = t * Math.PI;
          requestAnimationFrame(anim);
        } else {
          tc.position.y = startY; tc.rotation.x = 0;
        }
      };
      anim();
    }
    if (!cardObj) {
      const catMap = { romantic: "flirty", spicy: "foreplay", dare: "roleplay", deep: "connection" };
      const pool = deck.filter(c => String(c.cat || "").toLowerCase() === (catMap[stackCat] || "connection"));
      cardObj = (pool.length ? pool : deck)[Math.floor(Math.random() * (pool.length || deck.length))];
    }
    if (cardObj) {
      if (broadcast) sendNetPacket({ type: "TABLE_CARD_FLIP", stackCat, card: cardObj });
      openCardPresentationModal(cardObj, true);
    }
  },

  rollTableDie(forcedVal = null, broadcast = true) {
    const val = forcedVal || (Math.floor(Math.random() * 6) + 1);
    const rots = { 1: [0, -Math.PI / 2, 0], 2: [0, Math.PI / 2, 0], 3: [Math.PI / 2, 0, 0], 4: [-Math.PI / 2, 0, 0], 5: [0, 0, 0], 6: [0, Math.PI, 0] };
    this.dieAnim = { t: 0, startX: this.dieMesh.position.x, endX: (Math.random() - 0.5) * 0.9, targetRot: rots[val] || [0, 0, 0] };
    playTone(520 + val * 45, 0.12);
    if (broadcast) sendNetPacket({ type: "TABLE_DIE_ROLL", value: val });
    showToastBanner("🎲 Tabletop Die Rolled: " + val, "Synced to partner phone!");
  },

  buildGarageCars() {
    ["p1", "p2"].forEach((pk, idx) => {
      if (this.cars[pk]) this.scene.remove(this.cars[pk]);
      const holder = new THREE.Group();
      holder.position.set(idx === 0 ? 6.8 : 9.6, 0, -0.5);
      const mods = appData.carMods?.[pk] || { body: idx === 0 ? "#fb7185" : "#38bdf8" };
      const bodyHex = new THREE.Color(mods.body || "#fb7185").getHex();
      const fb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 2.7), new THREE.MeshStandardMaterial({ color: bodyHex, metalness: 0.55, roughness: 0.25 }));
      fb.position.y = 0.45; holder.add(fb);
      this.scene.add(this.tag(holder, "garage", { pk }));
      this.cars[pk] = holder;

      const eqCar = appData.equippedCars?.[pk] || "car_default";
      const glbPath = appData.customCarGlb?.[pk] || ASSET_MANIFEST[eqCar]?.glb || "models/vehicles/car_default.glb";
      const gl = getGLTFLoader();
      if (gl) {
        gl.load(buildAssetUrl(glbPath), gltf => {
          holder.remove(fb);
          const m = gltf.scene.clone(), box = new THREE.Box3().setFromObject(m), sz = new THREE.Vector3(); box.getSize(sz);
          m.scale.setScalar(2.85 / (Math.max(sz.x, sz.y, sz.z) || 1));
          const sb = new THREE.Box3().setFromObject(m), ctr = new THREE.Vector3(); sb.getCenter(ctr);
          m.position.set(-ctr.x, -sb.min.y, -ctr.z);
          if (!mods.useFactoryPaint) {
            m.traverse(ch => { if (ch.isMesh && ch.material) { ch.material = ch.material.clone(); ch.material.color.setHex(bodyHex); } });
          }
          holder.add(m);
        }, undefined, () => {});
      }
    });
  },

  buildSims() {
    const hs = ensureHomeState();
    ["p1", "p2"].forEach((pk, idx) => {
      if (this.sims[pk]) this.scene.remove(this.sims[pk]);
      const st = hs.simStyle?.[pk] || { skin: "#f1c27d", hair: "#4b2e2a", outfit: idx === 0 ? "#fb7185" : "#38bdf8", finish: "silk" };
      const holder = new THREE.Group();
      holder.position.set(idx === 0 ? -1.45 : 1.45, 0, 0.7);
      holder.rotation.y = idx === 0 ? 1.15 : -1.15;
      holder.visible = hs.simVisible?.[pk] !== false;
      const fb = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 1.5, 12), new THREE.MeshStandardMaterial({ color: st.outfit }));
      fb.position.y = 0.75; holder.add(fb);
      this.scene.add(this.tag(holder, "wardrobe", { pk }));
      this.sims[pk] = holder;

      const gl = getGLTFLoader();
      if (gl) {
        gl.load("./models/avatar/sim_" + pk + ".glb", gltf => {
          holder.remove(fb);
          const m = gltf.scene.clone();
          const rough = st.finish === "silk" ? 0.18 : (st.finish === "velvet" ? 0.88 : (st.finish === "leather" ? 0.34 : 0.6));
          const metal = st.finish === "silk" ? 0.25 : (st.finish === "leather" ? 0.15 : 0.05);
          m.traverse(ch => {
            if (!ch.isMesh || !ch.material) return;
            ch.material = ch.material.clone();
            if (/head|hand|neck/i.test(ch.name)) ch.material.color.set(st.skin);
            else if (/hair/i.test(ch.name)) ch.material.color.set(st.hair);
            else if (/outfit|torso|arm/i.test(ch.name)) { ch.material.color.set(st.outfit); ch.material.roughness = rough; ch.material.metalness = metal; }
          });
          holder.add(m);
        }, undefined, () => {});
      }
    });
  },

  refreshPets() {
    if (this.petGroup) this.scene.remove(this.petGroup);
    this.petGroup = new THREE.Group();
    this.petGroup.position.set(-3.4, 0, 1.4);
    const pets = appData.pets || [];
    if (!pets.length) return;
    const pet = pets[0];
    const fb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 14), new THREE.MeshStandardMaterial({ color: pet.species === "cat" ? 0xf59e0b : 0xb45309 }));
    fb.position.y = 0.34; this.petGroup.add(fb);
    this.scene.add(this.tag(this.petGroup, "pet"));
    const gl = getGLTFLoader();
    if (gl && pet.model) {
      gl.load(buildAssetUrl(pet.model), gltf => {
        this.petGroup.remove(fb);
        const m = gltf.scene.clone(); m.scale.setScalar(1.0); this.petGroup.add(m);
        if (pet.accessory) {
          gl.load(buildAssetUrl(pet.accessory), ag => {
            const acc = ag.scene.clone(); acc.scale.setScalar(0.75);
            acc.position.set(0, /crown/i.test(pet.accessory) ? 0.92 : 0.48, 0.16);
            this.petGroup.add(acc);
          }, undefined, () => {});
        }
      }, undefined, () => {});
    }
  },

  triggerPetEffect(kind, broadcast = true) {
    if (!appData.pets || !appData.pets.length) return;
    const pet = appData.pets[0];
    if (broadcast) {
      if (kind === "feed") pet.hunger = Math.min(100, (pet.hunger || 50) + 25);
      if (kind === "bathe") pet.cleanliness = Math.min(100, (pet.cleanliness || 50) + 25);
      awardCoins(5, kind === "feed" ? "Fed " + pet.name + "! 🍖" : "Bathed " + pet.name + "! 🛁");
      sendNetPacket({ type: "PET_ACTION", action: kind });
    }
    if (this.scene && this.petGroup) {
      const origin = this.petGroup.position.clone();
      if (kind === "feed") {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.12, 16), new THREE.MeshStandardMaterial({ color: 0xf43f5e }));
        bowl.position.set(origin.x + 0.55, 0.08, origin.z + 0.35);
        this.scene.add(bowl);
        setTimeout(() => this.scene.remove(bowl), 3000);
      } else if (kind === "bathe") {
        for (let i = 0; i < 12; i++) {
          const b = new THREE.Mesh(new THREE.SphereGeometry(0.08 + Math.random() * 0.08, 10, 10), new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.78 }));
          b.position.set(origin.x + (Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.4, origin.z + (Math.random() - 0.5) * 0.8);
          this.scene.add(b);
          let life = 0;
          const up = () => { life++; b.position.y += 0.03; b.material.opacity -= 0.02; if (life < 45) requestAnimationFrame(up); else this.scene.remove(b); };
          up();
        }
      }
    }
    if (this.activeDrawer === "pet") this.openDrawer("pet");
  },

  rebuildDecorFurniture() {
    if (!this.decorGroup) return;
    while (this.decorGroup.children.length) this.decorGroup.remove(this.decorGroup.children[0]);
    const items = ensureHomeState().furniture || [];
    const gl = getGLTFLoader();
    items.forEach((it, idx) => {
      const g = new THREE.Group(); g.position.set(it.x, 0, it.z); g.rotation.y = it.rot || 0;
      const fb = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.8), new THREE.MeshStandardMaterial({ color: 0xf472b6 })); fb.position.y = 0.3; g.add(fb);
      this.decorGroup.add(this.tag(g, "decorItem", { decorIdx: idx }));
      if (gl && it.model) {
        gl.load(buildAssetUrl(it.model), gltf => {
          g.remove(fb);
          const m = gltf.scene.clone(), b = new THREE.Box3().setFromObject(m), s = new THREE.Vector3(); b.getSize(s);
          m.scale.setScalar(1.2 / (Math.max(s.x, s.y, s.z) || 1));
          g.add(m);
        }, undefined, () => {});
      }
    });
  },

  syncVisuals() {
    const hs = ensureHomeState();
    const hCoins = document.getElementById("homeCoinsPill"); if (hCoins) hCoins.textContent = "🪙 " + appData.coins;
    if (this.fireMesh) this.fireMesh.visible = hs.fireOn !== false;
    if (this.fireLight) this.fireLight.visible = hs.fireOn !== false;
    if (this.wallMat && hs.wallColor) this.wallMat.color.set(hs.wallColor);
    if (this.floorMat && hs.floorColor) this.floorMat.color.set(hs.floorColor);
    const tl = new THREE.TextureLoader();
    if (hs.wallTex && this.wallMat) tl.load(buildAssetUrl(hs.wallTex), t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); this.wallMat.map = t; this.wallMat.needsUpdate = true; });
    if (hs.floorTex && this.floorMat) tl.load(buildAssetUrl(hs.floorTex), t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); this.floorMat.map = t; this.floorMat.needsUpdate = true; });
    (hs.frames || []).forEach((dataUrl, idx) => {
      if (dataUrl && this.frameMeshes[idx]) {
        const img = new Image();
        img.onload = () => {
          const tex = new THREE.Texture(img); tex.needsUpdate = true;
          this.frameMeshes[idx].material.map = tex;
          this.frameMeshes[idx].material.color.setHex(0xffffff);
          this.frameMeshes[idx].material.needsUpdate = true;
        };
        img.src = dataUrl;
      }
    });
    this.buildGarageCars();
    this.buildSims();
    this.refreshPets();
    this.rebuildDecorFurniture();
  },

  focusRoom(roomKey, btnEl) {
    const r = HOME_ROOMS[roomKey] || HOME_ROOMS.living;
    this.camTargetPos.set(...r.pos);
    this.camTargetLook.set(...r.look);
    document.querySelectorAll(".home3d-cam-bar .home3d-pill").forEach(b => b.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");
    const h = document.getElementById("home3DHint"); if (h) h.textContent = r.label;
    if (roomKey === "garage") this.openDrawer("garage");
    else if (roomKey === "bedroom") this.openDrawer("wardrobe");
    else if (roomKey === "pet") this.openDrawer("pet");
    else this.closeDrawer();
  },

  toggleDecorMode() {
    this.decorMode = !this.decorMode;
    if (this.decorGrid) this.decorGrid.visible = this.decorMode;
    const btn = document.getElementById("homeDecorBtn"); if (btn) btn.classList.toggle("active", this.decorMode);
    if (this.decorMode) this.openDrawer("decor");
    else this.closeDrawer();
  },

  closeDrawer() {
    this.activeDrawer = null;
    const d = document.getElementById("home3DDrawer"); if (d) d.classList.remove("open");
  },

  openDrawer(kind, extraIdx) {
    const d = document.getElementById("home3DDrawer"); if (!d) return;
    this.activeDrawer = kind;
    const closeBtn = '<button class="btn btn-secondary" style="padding:3px 8px;" onclick="Home3D.closeDrawer()">✕</button>';
    const hs = ensureHomeState();

    if (kind === "games") {
      d.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3 style="margin:0;color:var(--gold);">🎲 Launch Board Game</h3>' + closeBtn + '</div>' +
        [["life", "🚗 Path of Sparks 3D"], ["monopoly", "🏡 Sweetheart Estates 3D"], ["battleship", "🚢 Secret Fleet 3D"], ["clue", "🔍 Midnight Manor Mystery 3D"], ["chutes", "🎢 Sparks & Slides 3D"], ["candyland", "🍬 Velvet Trail 3D"]].map(([id, lbl]) =>
          '<button class="btn" style="width:100%;margin-bottom:7px;" onclick="Home3D.closeDrawer();launchBoard(\'' + id + '\')">' + lbl + '</button>'
        ).join("");
    } else if (kind === "garage") {
      const vehs = getAssetModels("models/vehicles").slice(0, 24);
      d.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3 style="margin:0;color:var(--gold);">🏎️ Garage & Paint</h3>' + closeBtn + '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">' +
          '<label style="font-size:0.74rem;">P1 Paint<input type="color" value="' + (appData.carMods?.p1?.body || "#fb7185") + '" onchange="appData.carMods.p1.body=this.value;appData.carMods.p1.useFactoryPaint=false;saveAppData(true);Home3D.buildGarageCars();" /></label>' +
          '<label style="font-size:0.74rem;">P2 Paint<input type="color" value="' + (appData.carMods?.p2?.body || "#38bdf8") + '" onchange="appData.carMods.p2.body=this.value;appData.carMods.p2.useFactoryPaint=false;saveAppData(true);Home3D.buildGarageCars();" /></label>' +
        '</div>' +
        '<div style="display:flex;gap:5px;margin-bottom:8px;"><button class="btn btn-secondary" style="flex:1;font-size:0.72rem;" onclick="restoreFactoryGlbPaint(\'p1\');Home3D.buildGarageCars();">P1 Factory</button><button class="btn btn-secondary" style="flex:1;font-size:0.72rem;" onclick="restoreFactoryGlbPaint(\'p2\');Home3D.buildGarageCars();">P2 Factory</button></div>' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;"><span style="font-size:0.74rem;color:var(--gold);">Select Parked Vehicle (.glb):</span><select id="garageAssignPk" style="width:auto;padding:3px 6px;font-size:0.72rem;"><option value="p1">' + escapeHtml(appData.p1Name) + '</option><option value="p2">' + escapeHtml(appData.p2Name) + '</option></select></div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">' +
          vehs.map(v => '<div class="list-row" style="flex-direction:column;padding:5px;cursor:pointer;text-align:center;" onclick="const pk=document.getElementById(\'garageAssignPk\')?.value||\'p1\';appData.customCarGlb=appData.customCarGlb||{};appData.customCarGlb[pk]=\'' + v.path + '\';ASSET_MANIFEST[\'custom_\'+pk]={glb:\'' + v.path + '\'};appData.equippedCars[pk]=\'custom_\'+pk;saveAppData(true);Home3D.buildGarageCars();">' +
            (v.thumbnail ? '<img src="' + buildAssetUrl(v.thumbnail) + '" style="width:100%;height:56px;object-fit:cover;border-radius:6px;" />' : '') +
            '<div style="font-size:0.62rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;width:100%;">' + escapeHtml(v.name) + '</div></div>').join("") +
        '</div>';
    } else if (kind === "wardrobe") {
      d.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3 style="margin:0;color:var(--gold);">💄 Sim Wardrobe</h3>' + closeBtn + '</div>' +
        ["p1", "p2"].map(pk => {
          const st = hs.simStyle[pk] || { skin: "#f1c27d", hair: "#4b2e2a", outfit: "#fb7185", finish: "silk" };
          const pname = pk === "p1" ? appData.p1Name : appData.p2Name;
          return '<div class="list-row" style="flex-direction:column;align-items:stretch;">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;"><strong style="color:#fda4af;">' + escapeHtml(pname) + '</strong>' +
            '<label style="font-size:0.72rem;"><input type="checkbox" ' + (hs.simVisible[pk] !== false ? "checked" : "") + ' onchange="appData.homeState.simVisible.' + pk + '=this.checked;saveAppData(true);Home3D.buildSims();" /> Show Sim</label></div>' +
            '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px;font-size:0.7rem;">' +
              '<label>Skin<input type="color" value="' + st.skin + '" onchange="appData.homeState.simStyle.' + pk + '.skin=this.value;saveAppData(true);Home3D.buildSims();" /></label>' +
              '<label>Hair<input type="color" value="' + st.hair + '" onchange="appData.homeState.simStyle.' + pk + '.hair=this.value;saveAppData(true);Home3D.buildSims();" /></label>' +
              '<label>Outfit<input type="color" value="' + st.outfit + '" onchange="appData.homeState.simStyle.' + pk + '.outfit=this.value;saveAppData(true);Home3D.buildSims();" /></label>' +
            '</div>' +
            '<select style="font-size:0.74rem;padding:4px;" onchange="appData.homeState.simStyle.' + pk + '.finish=this.value;saveAppData(true);Home3D.buildSims();">' +
              ["silk", "velvet", "leather", "matte"].map(f => '<option value="' + f + '" ' + (st.finish === f ? "selected" : "") + '>Finish: ' + f.toUpperCase() + '</option>').join("") +
            '</select></div>';
        }).join("");
    } else if (kind === "frame") {
      const fIdx = extraIdx || 0;
      d.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3 style="margin:0;color:var(--gold);">🖼️ Wall Frame #' + (fIdx + 1) + '</h3>' + closeBtn + '</div>' +
        '<p style="font-size:0.78rem;color:var(--muted);">Upload a photo from your phone — compressed automatically & synced to your partner\'s 3D Living Room!</p>' +
        '<input type="file" accept="image/*" onchange="Home3D.uploadWallFrame(' + fIdx + ', this)" />';
    } else if (kind === "decor") {
      const furn = getAssetModels("models/household_items").slice(0, 20);
      d.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3 style="margin:0;color:var(--gold);">🛋️ 10x10 Decor Mode</h3>' + closeBtn + '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">' +
          '<label style="font-size:0.74rem;">Wall Color<input type="color" value="' + (hs.wallColor || "#2d1527") + '" onchange="appData.homeState.wallColor=this.value;saveAppData(true);Home3D.syncVisuals();" /></label>' +
          '<label style="font-size:0.74rem;">Floor Color<input type="color" value="' + (hs.floorColor || "#3b2318") + '" onchange="appData.homeState.floorColor=this.value;saveAppData(true);Home3D.syncVisuals();" /></label>' +
        '</div>' +
        '<div style="font-size:0.74rem;color:var(--muted);margin-bottom:6px;">Select an item, then tap the 10×10 floor grid to place! Tap placed item to rotate 90°.</div>' +
        '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;">' +
          furn.map(f => '<div class="list-row" style="flex-direction:column;padding:5px;cursor:pointer;text-align:center;' + (this.selectedDecorModel === f.path ? "border-color:var(--gold);" : "") + '" onclick="Home3D.selectedDecorModel=\'' + f.path + '\';Home3D.openDrawer(\'decor\');">' +
            (f.thumbnail ? '<img src="' + buildAssetUrl(f.thumbnail) + '" style="width:100%;height:56px;object-fit:cover;border-radius:6px;" />' : '') +
            '<div style="font-size:0.66rem;">' + escapeHtml(f.name) + '</div></div>').join("") +
        '</div>' +
        '<button class="btn btn-danger" style="width:100%;font-size:0.74rem;" onclick="appData.homeState.furniture=[];saveAppData(true);Home3D.rebuildDecorFurniture();">Clear Placed Furniture</button>';
    } else if (kind === "pet") {
      const pet = appData.pets?.[0];
      const accs = getAssetModels("models/pet_accessories");
      const skins = getAssetModels("models/pet_skins");
      const extraPets = getAssetModels("models/pets");
      if (!pet) {
        d.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;"><h3 style="margin:0;color:var(--gold);">🐾 Pet Corner</h3>' + closeBtn + '</div><p style="font-size:0.8rem;">Adopt your free starter pet!</p><button class="btn btn-gold" style="width:100%;" onclick="openPetAdoptionModal()">Adopt Free Starter Pet</button>';
      } else {
        d.innerHTML =
          '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><h3 style="margin:0;color:var(--gold);">🐾 ' + escapeHtml(pet.name) + '</h3>' + closeBtn + '</div>' +
          '<div style="font-size:0.74rem;margin-bottom:3px;">🍖 Hunger: ' + Math.round(pet.hunger || 80) + '%</div><div class="meter-bar" style="margin-bottom:7px;"><div class="meter-fill" style="width:' + (pet.hunger || 80) + '%;background:#f59e0b;"></div></div>' +
          '<div style="font-size:0.74rem;margin-bottom:3px;">🛁 Cleanliness: ' + Math.round(pet.cleanliness || 80) + '%</div><div class="meter-bar" style="margin-bottom:10px;"><div class="meter-fill" style="width:' + (pet.cleanliness || 80) + '%;background:#38bdf8;"></div></div>' +
          '<div style="display:flex;gap:6px;margin-bottom:8px;">' +
            '<button class="btn btn-gold" style="flex:1;" onclick="Home3D.triggerPetEffect(\'feed\', true)">🍖 Feed</button>' +
            '<button class="btn" style="flex:1;" onclick="Home3D.triggerPetEffect(\'bathe\', true)">🛁 Bathe</button>' +
          '</div>' +
          '<button class="btn btn-secondary" style="width:100%;margin-bottom:10px;" onclick="appData.walkPetOnBoard=true;saveAppData(true);Home3D.closeDrawer();launchBoard(\'life\');">🐕 Walk on Track Together</button>' +
          '<div style="font-size:0.74rem;color:var(--gold);margin-bottom:4px;">🎀 Pet Wardrobe</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;">' +
            accs.map(a => '<button class="btn btn-secondary" style="font-size:0.7rem;padding:4px 8px;" onclick="appData.pets[0].accessory=\'' + a.path + '\';saveAppData(true);Home3D.refreshPets();">' + escapeHtml(a.name) + '</button>').join("") +
            '<button class="btn btn-secondary" style="font-size:0.7rem;padding:4px 8px;" onclick="appData.pets[0].accessory=null;saveAppData(true);Home3D.refreshPets();">None</button>' +
          '</div>' +
          '<div style="font-size:0.74rem;color:var(--gold);margin-bottom:4px;">✨ Breeds &amp; Skins (30 🪙)</div>' +
          '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
            skins.map(s => '<button class="btn btn-secondary" style="font-size:0.68rem;padding:4px 7px;" onclick="buyExtraPetOrSkin(\'' + s.path + '\',\'' + s.name + '\',30,true)">' + escapeHtml(s.name) + '</button>').join("") +
            extraPets.map(p => '<button class="btn btn-secondary" style="font-size:0.68rem;padding:4px 7px;" onclick="buyExtraPetOrSkin(\'' + p.path + '\',\'' + p.name + '\',30,false)">' + escapeHtml(p.name) + '</button>').join("") +
          '</div>';
      }
    }
    d.classList.add("open");
  },

  uploadWallFrame(idx, input) {
    const file = input.files && input.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement("canvas");
        const maxW = 480;
        const sc = Math.min(1, maxW / img.width);
        cv.width = Math.round(img.width * sc); cv.height = Math.round(img.height * sc);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        const compressed = cv.toDataURL("image/jpeg", 0.72);
        ensureHomeState().frames[idx] = compressed;
        saveAppData(true);
        this.syncVisuals();
        showToastBanner("🖼️ Frame Updated!", "Photo synced to 3D Living Room!");
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  },

  bindInteractions(canvas) {
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let downX = 0, downY = 0;
    canvas.addEventListener("pointerdown", e => { downX = e.clientX; downY = e.clientY; });
    canvas.addEventListener("pointerup", e => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, this.camera);

      // Decor placement onto floor grid
      if (this.decorMode && this.selectedDecorModel) {
        const floorObj = this.scene.getObjectByName("homeFloor");
        if (floorObj) {
          const fh = raycaster.intersectObject(floorObj);
          if (fh.length) {
            const p = fh[0].point;
            const gx = Math.round(p.x), gz = Math.round(p.z);
            ensureHomeState().furniture.push({ model: this.selectedDecorModel, x: gx, z: gz, rot: 0 });
            saveAppData(true);
            this.rebuildDecorFurniture();
            showToastBanner("🛋️ Placed!", "Tap furniture to rotate 90°.");
            return;
          }
        }
      }

      const hits = raycaster.intersectObjects(this.interactables, true);
      if (!hits.length) return;
      const ud = hits[0].object.userData || {};
      if (ud.zone === "cardstack") this.animateCardFlip(ud.stackCat, null, true);
      else if (ud.zone === "die") this.rollTableDie(null, true);
      else if (ud.zone === "table") this.openDrawer("games");
      else if (ud.zone === "garage") this.focusRoom("garage", document.getElementById("camGarageBtn"));
      else if (ud.zone === "wardrobe") this.focusRoom("bedroom", document.getElementById("camBedroomBtn"));
      else if (ud.zone === "pet") this.focusRoom("pet", document.getElementById("camPetBtn"));
      else if (ud.zone === "frame") this.openDrawer("frame", ud.frameIdx || 0);
      else if (ud.zone === "fireplace") {
        const hs = ensureHomeState(); hs.fireOn = !hs.fireOn; saveAppData(true); this.syncVisuals();
        if (hs.fireOn) {
          const c = drawFilteredCard(2);
          if (c) openCardPresentationModal(c, true);
        }
      } else if (ud.zone === "decorItem" && this.decorMode) {
        const it = ensureHomeState().furniture[ud.decorIdx];
        if (it) { it.rot = (it.rot || 0) + Math.PI / 2; saveAppData(true); this.rebuildDecorFurniture(); }
      }
    });
  }
};
window.Home3D = Home3D;

loadDependencies(() => {
  loadAssetMap().then(() => {
    hydrateAllUI();
    Home3D.init();
    if (!appData.pets || !appData.pets.length) openPetAdoptionModal();
  });
});

// ==========================================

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

// ==========================================

(function() {
  // --- 1. GLOSSY SHOWROOM PBR LIGHTING & CLEARCOAT SHADERS ---
  function applyShowroomLighting(renderer, scene) {
    if (!renderer || !scene || !window.THREE) return;
    try {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.25;
      if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
      else if (THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;

      // Build lightweight studio reflection environment for glossy car clearcoat
      if (!scene.environment && typeof THREE.PMREMGenerator === "function") {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0x2a1b3d);
        const topPanel = new THREE.Mesh(
          new THREE.PlaneGeometry(16, 16),
          new THREE.MeshBasicMaterial({ color: 0xfff5e4, side: THREE.DoubleSide })
        );
        topPanel.position.set(0, 8, 0);
        topPanel.rotation.x = Math.PI / 2;
        const sidePanel = new THREE.Mesh(
          new THREE.PlaneGeometry(16, 8),
          new THREE.MeshBasicMaterial({ color: 0xf472b6, side: THREE.DoubleSide })
        );
        sidePanel.position.set(8, 3, 4);
        sidePanel.rotation.y = -Math.PI / 2;
        envScene.add(topPanel, sidePanel);
        const rt = pmrem.fromScene(envScene, 0.04);
        scene.environment = rt.texture;
        pmrem.dispose();
      }
    } catch (e) {}
  }

  window.upgradeVehicleToShowroomGloss = function(rootObj, tintHex) {
    if (!rootObj || !window.THREE) return;
    rootObj.traverse(ch => {
      if (!ch.isMesh) return;
      if (ch.geometry && typeof ch.geometry.computeVertexNormals === "function") {
        ch.geometry.computeVertexNormals();
      }
      const oldMat = ch.material;
      const matName = ((oldMat && oldMat.name) || ch.name || "").toLowerCase();
      // Keep tires/glass distinct while giving body panels high-gloss automotive clearcoat
      if (matName.includes("tire") || matName.includes("wheel") || matName.includes("rubber")) {
        ch.material = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.75, metalness: 0.1 });
      } else if (matName.includes("glass") || matName.includes("window")) {
        ch.material = new THREE.MeshPhysicalMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.72 });
      } else {
        const baseColor = tintHex ? new THREE.Color(tintHex) : (oldMat && oldMat.color ? oldMat.color.clone() : new THREE.Color(0xec4899));
        ch.material = new THREE.MeshPhysicalMaterial({
          color: baseColor,
          map: (oldMat && oldMat.map) || null,
          metalness: 0.62,
          roughness: 0.16,
          clearcoat: 1.0,
          clearcoatRoughness: 0.07,
          reflectivity: 1.0
        });
      }
    });
  };

  // --- 2. DUAL REALISTIC (.GLB) & STYLIZED ANIMATED SIM BUILDER ---
  function buildStylizedSimGroup(styleObj) {
    const g = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: styleObj?.skin || "#f1c27d", roughness: 0.55 });
    const hair = new THREE.MeshStandardMaterial({ color: styleObj?.hair || "#3b2314", roughness: 0.65 });
    const outfit = new THREE.MeshPhysicalMaterial({ color: styleObj?.outfit || "#ec4899", roughness: 0.42, sheen: 0.6 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.08, 0.07, 0.52, 12);
    const lLeg = new THREE.Mesh(legGeo, pants); lLeg.position.set(-0.1, 0.26, 0);
    const rLeg = new THREE.Mesh(legGeo, pants); rLeg.position.set(0.1, 0.26, 0);
    // Torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.54, 14), outfit);
    torso.position.y = 0.78;
    // Arms
    const armGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.46, 10);
    const lArm = new THREE.Mesh(armGeo, skin); lArm.position.set(-0.22, 0.78, 0); lArm.rotation.z = 0.12;
    const rArm = new THREE.Mesh(armGeo, skin); rArm.position.set(0.22, 0.78, 0); rArm.rotation.z = -0.12;
    // Head & Hair Cap
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 16), skin);
    head.position.y = 1.24;
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.182, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58), hair);
    hairCap.position.y = 1.26;

    g.add(lLeg, rLeg, torso, lArm, rArm, head, hairCap);
    g.userData.isStylizedSim = true;
    return g;
  }

  // --- 3. FIRST-TIME CHARACTER CREATOR FLOW ---
  window.openCharacterCreatorModal = function() {
    const modal = document.getElementById("charCreatorModal");
    if (!modal) return;
    const sel = document.getElementById("ccAvatarModel");
    if (sel && sel.options.length <= 1) {
      const avatars = (window.ASSET_MAP?.models || []).filter(m => m.category === "models/avatar");
      avatars.forEach(a => {
        const opt = document.createElement("option");
        opt.value = a.path;
        opt.textContent = "Realistic 3D: " + a.name;
        sel.appendChild(opt);
      });
    }
    modal.classList.add("open");
  };

  window.finishCharacterCreation = function(skipped) {
    const modal = document.getElementById("charCreatorModal");
    if (modal) modal.classList.remove("open");
    if (typeof appData === "object") {
      appData.characterCreated = true;
      if (!skipped) {
        const slot = document.getElementById("ccPartnerSlot")?.value || "p1";
        const typedName = (document.getElementById("ccPartnerName")?.value || "").trim();
        const modelChoice = document.getElementById("ccAvatarModel")?.value || "stylized";
        const skin = document.getElementById("ccSkinColor")?.value || "#f1c27d";
        const hair = document.getElementById("ccHairColor")?.value || "#3b2314";
        const outfit = document.getElementById("ccOutfitColor")?.value || "#ec4899";

        if (typedName) {
          if (slot === "p1") appData.p1Name = typedName;
          else appData.p2Name = typedName;
          if (typeof syncPartnerNames === "function") syncPartnerNames(false);
        }
        if (!appData.homeState) appData.homeState = {};
        if (!appData.homeState.simStyle) appData.homeState.simStyle = { p1: {}, p2: {} };
        appData.homeState.simStyle[slot] = { model: modelChoice, skin, hair, outfit };
      }
      if (typeof saveAppData === "function") saveAppData(true);
      if (window.Home3D && typeof Home3D.buildSims === "function") Home3D.buildSims();
    }
    // Chain cleanly into Starter Pet Adoption if no pet exists yet
    if ((!Array.isArray(appData.pets) || appData.pets.length === 0) && typeof openPetAdoptionModal === "function") {
      openPetAdoptionModal(true);
    }
  };

  // --- 4. ONE-TIME STARTER PET SWAP ---
  window.swapStarterPetOnce = function() {
    if (!Array.isArray(appData.pets) || appData.pets.length === 0) return;
    if (appData.petSwapUsed) {
      alert("You already used your 1 free starter pet swap! You can adopt additional pets anytime in the Pet Store using Love Coins.");
      return;
    }
    const current = appData.pets[0];
    const nextSpecies = current.species === "cat" ? "dog" : "cat";
    const ok = confirm("Use your ONE free starter swap to change " + current.name + " from a " + current.species.toUpperCase() + " to a " + nextSpecies.toUpperCase() + "? After this, extra pets cost Love Coins.");
    if (!ok) return;
    current.species = nextSpecies;
    current.model = nextSpecies === "cat" ? "models/pets/starter_cat.glb" : "models/pets/starter_dog.glb";
    appData.petSwapUsed = true;
    if (typeof saveAppData === "function") saveAppData(true);
    if (window.Home3D && typeof Home3D.refreshPets === "function") Home3D.refreshPets();
    if (typeof showToastBanner === "function") showToastBanner("🔄 Starter Pet Swapped!", current.name + " is now a " + nextSpecies + " (0 free swaps left).");
  };

  // --- 5. SEPARATED COFFEE TABLE CARDS, SEXY DICE LAUNCHER & SIDE GAME CONSOLE ---
  function setupSeparateTableAndGames() {
    if (!window.Home3D || !Home3D.scene) return;
    applyShowroomLighting(Home3D.renderer, Home3D.scene);

    // Upgrade parked garage cars to glossy showroom clearcoat
    ["p1", "p2"].forEach(k => {
      if (Home3D.cars && Home3D.cars[k]) {
        const cHex = appData?.homeState?.carColors?.[k] || (k === "p1" ? "#ec4899" : "#38bdf8");
        window.upgradeVehicleToShowroomGloss(Home3D.cars[k], cHex);
      }
    });

    // Replace plain cylinder Sims with real .glb avatars or stylized animated Sims
    if (Home3D.sims) {
      ["p1", "p2"].forEach((slot, i) => {
        const oldSim = Home3D.sims[slot];
        if (oldSim && oldSim.parent) oldSim.parent.remove(oldSim);
        const st = appData?.homeState?.simStyle?.[slot] || {};
        const simGroup = buildStylizedSimGroup(st);
        simGroup.position.set(i === 0 ? -1.45 : 1.45, 0, 0.35);
        simGroup.rotation.y = i === 0 ? Math.PI / 2.4 : -Math.PI / 2.4;
        Home3D.scene.add(simGroup);
        Home3D.sims[slot] = simGroup;

        // If user picked a realistic .glb avatar model, load it over the stylized mesh
        if (st.model && st.model !== "stylized" && window.THREE && THREE.GLTFLoader) {
          const loader = new THREE.GLTFLoader();
          if (THREE.DRACOLoader) {
            const draco = new THREE.DRACOLoader();
            draco.setDecoderPath("https://gstatic.com" + "/draco/versioned/decoders/1.5.6/");
            loader.setDRACOLoader(draco);
          }
          loader.load("./" + st.model, gltf => {
            const m = gltf.scene;
            const box = new THREE.Box3().setFromObject(m);
            const size = new THREE.Vector3(); box.getSize(size);
            const scale = 1.45 / Math.max(size.y || 1, 0.01);
            m.scale.setScalar(scale);
            m.position.set(simGroup.position.x, 0, simGroup.position.z);
            m.rotation.y = simGroup.rotation.y;
            Home3D.scene.remove(simGroup);
            Home3D.scene.add(m);
            Home3D.sims[slot] = m;
          }, undefined, () => {});
        }
      });
    }

    // Style the tabletop die as Pink/Gold Sexy Dice & wire tap -> launchBoard('spicydice')
    if (Home3D.dieMesh) {
      Home3D.dieMesh.material = new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e,
        emissive: 0x4c0519,
        roughness: 0.18,
        metalness: 0.35,
        clearcoat: 1.0
      });
      Home3D.dieMesh.userData.zone = "sexy_dice";
      Home3D.dieMesh.userData.launchSpicyDice = true;
    }

    // Add a dedicated Side Game Board Rack beside the Living Room TV/Couch so boards never overlap cards
    if (!Home3D.scene.getObjectByName("sideBoardGameRack")) {
      const rack = new THREE.Group();
      rack.name = "sideBoardGameRack";
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.85, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.5 })
      );
      stand.position.y = 0.425;
      rack.add(stand);

      const boxColors = [0xec4899, 0x38bdf8, 0xfbbf24, 0xa855f7];
      boxColors.forEach((col, idx) => {
        const gameBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.36, 0.38),
          new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.25, clearcoat: 0.8 })
        );
        gameBox.position.set(-0.32 + idx * 0.21, 1.03, 0);
        rack.add(gameBox);
      });

      rack.position.set(2.45, 0, -2.1);
      rack.rotation.y = -0.35;
      if (typeof Home3D.registerInteractable === "function") {
        Home3D.registerInteractable(rack, "game_rack");
      } else {
        rack.traverse(c => { c.userData.zone = "game_rack"; });
        if (Array.isArray(Home3D.interactables)) Home3D.interactables.push(rack);
      }
      Home3D.scene.add(rack);
    }
  }

  // --- 6. DEDICATED ✥ MOVE HANDLE ON QUICK CHAT DOCK (ZERO TEXT SELECTION) ---
  function installQuickChatMoveHandle() {
    const dock = document.getElementById("quickChatDock");
    if (!dock) return;
    const head = dock.querySelector(".qchat-head");
    if (!head || document.getElementById("qchatDragHandle")) return;

    head.style.userSelect = "none";
    head.style.webkitUserSelect = "none";

    const handle = document.createElement("button");
    handle.id = "qchatDragHandle";
    handle.type = "button";
    handle.textContent = "✥";
    handle.title = "Drag to move Quick Chat";
    handle.style.cssText = "background:#2b1525; border:1px solid #fb7185; color:#fda4af; border-radius:6px; padding:2px 7px; font-size:0.85rem; cursor:grab; touch-action:none; user-select:none; -webkit-user-select:none; margin-right:4px;";
    handle.onclick = e => e.stopPropagation();

    head.insertBefore(handle, head.firstChild);

    let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;
    handle.addEventListener("pointerdown", e => {
      e.stopPropagation();
      e.preventDefault();
      dragging = true;
      const rect = dock.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      handle.style.cursor = "grabbing";
      handle.setPointerCapture(e.pointerId);
    });

    handle.addEventListener("pointermove", e => {
      if (!dragging) return;
      e.preventDefault();
      const newLeft = Math.min(window.innerWidth - dock.offsetWidth - 4, Math.max(4, origLeft + (e.clientX - startX)));
      const newTop = Math.min(window.innerHeight - dock.offsetHeight - 4, Math.max(4, origTop + (e.clientY - startY)));
      dock.style.right = "auto";
      dock.style.bottom = "auto";
      dock.style.left = newLeft + "px";
      dock.style.top = newTop + "px";
    });

    handle.addEventListener("pointerup", e => {
      if (!dragging) return;
      dragging = false;
      handle.style.cursor = "grab";
      try { handle.releasePointerCapture(e.pointerId); } catch (err) {}
      const rect = dock.getBoundingClientRect();
      localStorage.setItem("afterHoursQChatPos", JSON.stringify({ left: rect.left, top: rect.top }));
    });
  }

  // --- 7. FIX BOARD GAME LAUNCHER & CANVAS RESIZING ---
  const origLaunchBoard = window.launchBoard;
  if (typeof origLaunchBoard === "function") {
    window.launchBoard = function(mode) {
      const hub = document.getElementById("home3DHub");
      if (hub) hub.classList.add("hidden");
      const gs = document.getElementById("gameScreen");
      if (gs) gs.style.display = "block";
      const res = origLaunchBoard.apply(this, arguments);
      setTimeout(() => {
        if (window.Engine3D) {
          if (typeof Engine3D.init === "function") Engine3D.init();
          applyShowroomLighting(Engine3D.renderer, Engine3D.scene);
          const c = document.getElementById("board3DCanvas") || document.querySelector("#gameScreen canvas");
          if (c && Engine3D.renderer && Engine3D.camera) {
            const w = c.clientWidth || window.innerWidth;
            const h = c.clientHeight || Math.max(360, window.innerHeight * 0.58);
            Engine3D.renderer.setSize(w, h, false);
            Engine3D.camera.aspect = w / h;
            Engine3D.camera.updateProjectionMatrix();
          }
        }
      }, 120);
      return res;
    };
  }

  window.addEventListener("DOMContentLoaded", () => {
    installQuickChatMoveHandle();

    // Intercept taps on Sexy Dice (launches spicydice) or Side Game Rack (opens game launcher)
    const homeCanvas = document.getElementById("home3DCanvas");
    if (homeCanvas && window.THREE) {
      homeCanvas.addEventListener("pointerup", e => {
        if (!window.Home3D || !Home3D.camera || !Home3D.scene) return;
        const rect = homeCanvas.getBoundingClientRect();
        const mouse = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        const ray = new THREE.Raycaster();
        ray.setFromCamera(mouse, Home3D.camera);
        const hits = ray.intersectObjects(Home3D.scene.children, true);
        for (const h of hits) {
          const z = h.object?.userData?.zone || h.object?.parent?.userData?.zone;
          if (z === "sexy_dice" || h.object?.userData?.launchSpicyDice) {
            if (typeof launchBoard === "function") launchBoard("spicydice");
            return;
          }
          if (z === "game_rack") {
            if (typeof showHome3DHub === "function") showHome3DHub(false);
            if (typeof switchMainTab === "function") switchMainTab("gamesTab", document.querySelector(".nav-tab[onclick*='gamesTab']"));
            return;
          }
        }
      });
    }

    if (window.Home3D && typeof Home3D.init === "function") {
      const origInit = Home3D.init.bind(Home3D);
      Home3D.init = function() {
        const r = origInit.apply(this, arguments);
        setTimeout(setupSeparateTableAndGames, 200);
        return r;
      };
      setTimeout(setupSeparateTableAndGames, 500);
    }

    // Show First-Time Character Creator on brand-new launch before Pet Adoption
    if (typeof appData === "object" && !appData.characterCreated && localStorage.getItem("afterHoursWizardDone") !== "true") {
      setTimeout(() => {
        const petM = document.getElementById("petAdoptionModal");
        if (petM) petM.classList.remove("open");
        window.openCharacterCreatorModal();
      }, 450);
    }
  });
})();

// ==========================================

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

  window.connectRelayRoom = function connectRelayRoom(code) {
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode) return;
    if (typeof mqtt === "undefined") { setTimeout(() => window.connectRelayRoom(cleanCode), 500); return; }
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
