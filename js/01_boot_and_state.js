window.THREE_READY = false;
let peerJsLoading = null;
let dependenciesLoading = null;
  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      const timeout = setTimeout(() => {
        s.onload = null;
        s.onerror = null;
        if (s.parentNode) s.parentNode.removeChild(s);
        rej(new Error("Timed out loading " + src));
      }, 15000);
      s.src = src;
      s.onload = () => {
        clearTimeout(timeout);
        res();
      };
      s.onerror = () => {
        clearTimeout(timeout);
        rej(new Error("Could not load " + src));
      };
      document.head.appendChild(s);
    });
  }
  function ensurePeerJs() {
    if (window.Peer) return Promise.resolve(window.Peer);
    if (!peerJsLoading) {
      peerJsLoading = (async () => {
        const sources = [
          "https://" + "unpkg.com" + "/peerjs@1.5.4/dist/peerjs.min.js",
          "https://" + "cdn.jsdelivr.net" + "/npm/peerjs@1.5.4/dist/peerjs.min.js"
        ];
        let lastError = null;
        for (const src of sources) {
          if (window.Peer) return window.Peer;
          try {
            await loadScript(src);
            if (window.Peer) return window.Peer;
            lastError = new Error("PeerJS script loaded without defining Peer.");
          } catch (error) {
            lastError = error;
          }
        }
        const error = new Error("Unable to load PeerJS from the available CDNs.");
        if (lastError) error.loadError = lastError;
        throw error;
      })().catch(error => {
        peerJsLoading = null;
        throw error;
      });
    }
    return peerJsLoading;
  }
  window.ensurePeerJs = ensurePeerJs;
  ensurePeerJs().catch(() => {});

  async function loadDependencies(cb) {
    if (!dependenciesLoading) {
      dependenciesLoading = (async () => {
        if (!window.THREE) {
          try { await loadScript("./three.min.js"); } catch (e) {
            try { await loadScript("https://" + "cdnjs.cloudflare.com" + "/ajax/libs/three.js/r128/three.min.js"); } catch (err) {}
          }
        }
        if (window.THREE) {
          const loadOptionalLoader = (localSrc, remoteSrc) => {
            loadScript(localSrc).catch(() => loadScript(remoteSrc)).catch(() => {});
          };
          if (!window.THREE.GLTFLoader) loadOptionalLoader("./GLTFLoader.js", "https://" + "cdn.jsdelivr.net" + "/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js");
          if (!window.THREE.DRACOLoader) loadOptionalLoader("./DRACOLoader.js", "https://" + "cdn.jsdelivr.net" + "/npm/three@0.128.0/examples/js/loaders/DRACOLoader.js");
        }
        window.THREE_READY = !!window.THREE;
      })().finally(() => {
        dependenciesLoading = null;
      });
    }
    await dependenciesLoading;
    if (typeof cb === "function") cb();
  }

// ==========================================

/* =========================================================
   1. UNIFIED STATE, LOVE COINS, ZERO-GUILT STREAK & ASSETS
   ========================================================= */
let _appData = JSON.parse(localStorage.getItem("afterHoursSuiteV2")) || {
  coins: 50, weeklyDone: 3, weeklyGoal: 4, freezeShields: 2,
  houseState: {
    activePartner: "p1",
    players: {
      p1: { floor: "downstairs", x: -0.8, y: 0, z: 1.55 },
      p2: { floor: "downstairs", x: 0.8, y: 0, z: 1.55 }
    }
  },
  wallStyles: {},
  equippedFurniture: { livingTable: "table_starter", gameTable: "table_starter", fireplace: "fireplace_starter" },
  ownedDecor: ["paint_ivory", "paint_sage", "table_starter", "fireplace_starter"],
  p1Name: "Partner 1", p2Name: "Partner 2",
  p1Mental: 75, p1Love: 80, p2Mental: 70, p2Love: 75,
  dailyPrompt: "What is one small thing I did recently that made you feel deeply loved or appreciated?",
  p1DailyAns: "", p2DailyAns: "", dailyRewarded: false,
  p1LoveLang: "Words of Affirmation", p2LoveLang: "Quality Time",
  p1Attachment: "Secure", p2Attachment: "Secure",
  quizIdx: 0, p1QuizAns: "", p2QuizAns: "", quizRewarded: false,
  calendar: [{ id: 1, title: "Friday Date Night", date: "2026-12-25", owner: "p1", privacy: "shared" }],
  groceries: [{ id: 1, text: "Strawberries & whipped cream", done: false }, { id: 2, text: "Sparkling cider", done: false }],
  todos: [{ id: 1, text: "Plan our next cozy movie pick", assignee: "p1", done: false }],
  forgetMeNots: [{ id: 1, label: "Favorite Coffee Order", value: "Iced Vanilla Oat Latte" }],
  memories: [],
  unlockedThemes: ["default"], activeTheme: "default",
  wallet: [], blankChecks: [], storeOverrides: {}, cooldowns: {}, customCatalog: [],
  unlockedCars: ["default"], equippedCars: { p1: "car_default", p2: "car_default" }, respinTokens: 1,
  unlockedSkins: ["default_stock"], equippedSkins: { p1: { car_default: "default_stock" }, p2: { car_default: "default_stock" } },
  enabledFeatures: { todayTab: true, myspaceTab: true, quizTab: true, gamesTab: true, lifeTab: true, memoryTab: true, rewardsTab: true, blindCard: true, location: true, vaultCard: true },
  notifPrefs: { chat: true, coupons: true, checkin: true },
  hardTopics: [], gratitudeJar: [], retros: [],
  chores: [{ id: 1, task: "Dinner dishes & kitchen reset", owner: "p1" }, { id: 2, task: "Weekly groceries & meal prep", owner: "p2" }],
  milestones: [{ id: 1, title: "Our Anniversary", date: "2024-06-15" }],
  boundaries: { p1: {}, p2: {} },
  soundtrack: [{ id: 1, song: "At Last — Etta James", note: "Reminds me of our first slow dance together ❤️" }],
  wishlist: [{ id: 1, forWho: "p1", title: "Cozy oversized fleece blanket", link: "", claimedBy: null }],
  activeTrivia: null,
  savedPlaces: [],
  partnerLocations: { p1: { place: "Home", time: "Ready", lat: null, lon: null }, p2: { place: "Home", time: "Ready", lat: null, lon: null } },
  vaultEnabled: true,
  vaultEntries: [{ id: 1, speaker: "Both Agreed", quote: "When either of us hits the 20-minute Pause button, we take a breather without texting heated follow-ups and return calmly.", tag: "Conflict & Pause", date: new Date().toLocaleDateString() }],
  partnershipAgreement: {
    "1. Communication & Conflict": ["Use soft 'I-statements' instead of 'you always' or 'you never' during disagreements.", "Honor the 20-minute Pause / Time-Out signal immediately without chasing or stonewalling."],
    "2. Finances & Household": ["Check in with each other before making unplanned purchases over $100.", "Use the Chore & Mental Load Balancer to trade tasks openly when one partner's battery is below 40%."],
    "3. Intimacy & Affection": ["Protect at least one screen-free connection window together every week."],
    "4. Family, Social & Boundaries": ["Discuss sensitive family or schedule topics via the Hard Topic Queue rather than right after work."]
  },
  musicEmbedUrl: "",
  mySpace: {
    p1: { mood: "Excited for date night ❤️", songTitle: "At Last — Etta James", songUrl: "", bio: "Counting down the hours until we hang out." },
    p2: { mood: "Cozy & relaxed ✨", songTitle: "Golden Hour — JVKE", songUrl: "", bio: "Ready for good music and 3D games." },
    bulletins: [{ id: 1, author: "p1", text: "Welcome to our Space! Drop your favorite song above and tell me how your day is going 💕", time: "Today", hearts: 1, replies: [] }]
  },
  carMods: {
    spectrumUnlocked: false, carbonTable: false, hoodTrophy: false, championshipChrome: false,
    p1: { body: "#fb7185", trim: "#fda4af", glow: "#fb7185", flame: "#f97316", decal: "racing_stripes", wheels: "stock", booster: false, underglow: false, spoiler: false, blower: false, plate: "LOVE 1", horn: "stock", nitroCharges: 0, lights: false, roof: null, trail: null, v8Sound: false, coinMagnet: false, bajaTruck: false, hydraulics: false, avatars: false, winch: false, emp: false, shield: false, draft: false, strobe: false, bobble: false, gps: false, hoverSkirt: false, dualExhaust: false },
    p2: { body: "#38bdf8", trim: "#7dd3fc", glow: "#38bdf8", flame: "#38bdf8", decal: "racing_stripes", wheels: "stock", booster: false, underglow: false, spoiler: false, blower: false, plate: "PLAYER2", horn: "stock", nitroCharges: 0, lights: false, roof: null, trail: null, v8Sound: false, coinMagnet: false, bajaTruck: false, hydraulics: false, avatars: false, winch: false, emp: false, shield: false, draft: false, strobe: false, bobble: false, gps: false, hoverSkirt: false, dualExhaust: false }
  },
  boardTokenMods: {
    p1: { fleetHull: "classic", fleetSonar: false, fleetSmoke: false, fleetHeartTorpedo: false, fleetAnchor: false, estatesToken: "key", estatesGoldenDeed: false, manorToken: "magnifier", manorSecretPassage: false, slidesToken: "heart", slidesWings: false, trailToken: "crown", trailSugarRush: false },
    p2: { fleetHull: "classic", fleetSonar: false, fleetSmoke: false, fleetHeartTorpedo: false, fleetAnchor: false, estatesToken: "flute", estatesGoldenDeed: false, manorToken: "mask", manorSecretPassage: false, slidesToken: "star", slidesWings: false, trailToken: "berry", trailSugarRush: false }
  },
  unlockedDecals: ["none", "racing_stripes"],
  unlockedWheels: ["stock"],
  carPowerSystem: {
    p1: { engine: "stock", maxSlots: 1, equippedPowerUps: ["overdrive"], charges: 2 },
    p2: { engine: "stock", maxSlots: 1, equippedPowerUps: ["reroll"], charges: 2 }
  },
  carPresets: { p1: [null, null, null], p2: [null, null, null] },
  crossGameMods: { yachtStyle: "classic", villaStyle: "cottage", diceStyle: "classic" },
  weatherState: { active: "clear", unlocked: ["clear", "rain", "sunset"] },
  enabledDeckCats: ["connection", "flirty", "foreplay", "erotic", "roleplay", "bdsm", "drinking", "smoking"],
  trophies: [],
  stats: {
    rolls: 0, nitroUses: 0, horns: 0, gamesPlayed: 0, modsInstalled: 0, paintsChanged: 0, coinsSpent: 0, coinsEarned: 50,
    checkIns: 0, blindReveals: 0, gratitudeNotes: 0, llActions: 0, chatsSent: 0, flirtySent: 0, nudgesSent: 0,
    pausesTaken: 0, repairsDone: 0, quizzesDone: 0, triviaWon: 0, retrosDone: 0, counselorUses: 0, vaultPins: 0,
    calendarAdded: 0, groceriesDone: 0, todosDone: 0, choresThanked: 0, memoriesSaved: 0, songsAdded: 0, usedTabs: []
  }
};

const appDataDescriptor = Object.getOwnPropertyDescriptor(window, "appData");
if (!appDataDescriptor || appDataDescriptor.configurable) {
  Object.defineProperty(window, "appData", {
    configurable: true,
    get: () => _appData,
    set: value => { _appData = value; }
  });
}

let chatHistory = JSON.parse(localStorage.getItem("afterHoursChat")) || [
  { sender: "p1", name: "Partner 1", text: "Welcome to our private space ❤️", time: "Now", coachNote: "Positive Love-Tone Filter is active." }
];
Object.defineProperty(window, "chatHistory", {
  configurable: true,
  get: () => chatHistory,
  set: value => { chatHistory = value; }
});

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

function setTrophyFilter(cat, btn) {
  activeTrophyFilter = cat;
  document.querySelectorAll("#trophyCatFilterBar .sub-pill").forEach(b => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  renderTrophyCase();
}

function evaluateAll204Trophies() {
  if (!appData.trophies) appData.trophies = [];
  const newly = [];
  ALL_204_TROPHIES.forEach(t => {
    if (appData.trophies.includes(t.id)) return;
    const passed = typeof t.check === "function" ? t.check() : (t.stat && (t.isAppField ? (appData[t.stat] || 0) : (appData.stats[t.stat] || 0)) >= t.target);
    if (passed) {
      appData.trophies.push(t.id);
      appData.coins += t.reward;
      appData.stats.coinsEarned = (appData.stats.coinsEarned || 0) + t.reward;
      newly.push(t);
    }
  });
  if (appData.trophies.length >= 15 && !appData.carMods?.hoodTrophy) {
    appData.carMods.hoodTrophy = true;
    if (typeof showToastBanner === "function") {
      showToastBanner("🏆 15-Trophy Reward!", "Unlocked 3D Golden Hood Trophy Ornament!");
    }
  }
  if (newly.length) {
    playTone(960, 0.24);
    if (typeof showToastBanner === "function") {
      showToastBanner("🏆 Trophy Unlocked: " + newly[0].title, "+" + newly.reduce((a, b) => a + b.reward, 0) + " Love Coins!");
    }
    renderTrophyCase();
  }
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

window.evaluateAll204Trophies = evaluateAll204Trophies;

const ASSET_MANIFEST = {
  car_default:         { glb: "models/vehicles/car_default.glb",             png: "images_2d/path_of_sparks/car_default.png",        fallbackEmoji: "🚗" },
  car_rose:            { glb: "models/vehicles/car1.glb",                    png: "images_2d/path_of_sparks/car1.png",               fallbackEmoji: "🏎️" },
  car_gold:            { glb: "models/vehicles/car2.glb",                    png: "images_2d/path_of_sparks/car2.png",               fallbackEmoji: "🚘" },
  life_board:          { glb: "models/path_of_sparks/board.glb",              png: "images_2d/path_of_sparks/board.png",              fallbackEmoji: "🗺️" },
  mansion:             { glb: "models/house/mansion.glb",                    png: "images_2d/path_of_sparks/mansion.png",            fallbackEmoji: "🏰" },
  dice:                { glb: "models/shared/dice.glb",                       png: "images_2d/shared/dice.png",                       fallbackEmoji: "🎲" },
  yacht_racer:         { glb: "models/fleet/yacht_racer.glb",                 png: "images_2d/fleet/yacht_racer.png",                 fallbackEmoji: "🚤" },
  superyacht:          { glb: "models/fleet/superyacht.glb",                  png: "images_2d/fleet/superyacht.png",                  fallbackEmoji: "🛥️" },
  galleon:             { glb: "models/fleet/galleon.glb",                     png: "images_2d/fleet/galleon.png",                     fallbackEmoji: "🏴‍☠️" },
  token_key:           { glb: "models/estates/token_key.glb",                 png: "images_2d/estates/token_key.png",                 fallbackEmoji: "🗝️" },
  token_ring:          { glb: "models/estates/token_ring.glb",                png: "images_2d/estates/token_ring.png",                fallbackEmoji: "💍" },
  token_magnifier:     { glb: "models/manor/token_magnifier.glb",             png: "images_2d/manor/token_magnifier.png",             fallbackEmoji: "🔍" },
  token_mask:          { glb: "models/manor/token_mask.glb",                  png: "images_2d/manor/token_mask.png",                  fallbackEmoji: "🎭" },
  token_cupid_heart:   { glb: "models/slides/token_cupid_heart.glb",          png: "images_2d/slides/token_cupid_heart.png",          fallbackEmoji: "💘" },
  token_star:          { glb: "models/slides/token_star.glb",                 png: "images_2d/slides/token_star.png",                 fallbackEmoji: "🌠" },
  token_strawberry:    { glb: "models/trail/token_strawberry.glb",            png: "images_2d/trail/token_strawberry.png",            fallbackEmoji: "🍓" },
  token_crown:         { glb: "models/trail/token_crown.glb",                 png: "images_2d/trail/token_crown.png",                 fallbackEmoji: "👑" },
  jet_cupid:           { glb: "models/air/jet_cupid.glb",                     png: "images_2d/air/jet_cupid.png",                     fallbackEmoji: "✈️" },
  biplane_skywriter:   { glb: "models/air/biplane_skywriter.glb",             png: "images_2d/air/biplane_skywriter.png",             fallbackEmoji: "🛩️" },
  heli_vip:            { glb: "models/air/heli_vip.glb",                      png: "images_2d/air/heli_vip.png",                      fallbackEmoji: "🚁" },
  firetruck_passion:   { glb: "models/service/firetruck_passion.glb",         png: "images_2d/service/firetruck_passion.png",         fallbackEmoji: "🚒" },
  police_love_patrol:  { glb: "models/service/police_love_patrol.glb",        png: "images_2d/service/police_love_patrol.png",        fallbackEmoji: "🚓" },
  ambulance_heartbeat: { glb: "models/service/ambulance_heartbeat.glb",       png: "images_2d/service/ambulance_heartbeat.png",       fallbackEmoji: "🚑" },
  towtruck_hooked:     { glb: "models/service/towtruck_hooked.glb",           png: "images_2d/service/towtruck_hooked.png",           fallbackEmoji: "🛻" },
  icecream_sweetheart: { glb: "models/service/icecream_sweetheart.glb",       png: "images_2d/service/icecream_sweetheart.png",       fallbackEmoji: "🍦" }
};

const VEHICLE_SKINS_MAP = {
  car_default: [
    { skinId: "default_stock",  name: "Stock Convertible",     cost: 0,  glb: "models/vehicles/car_default.glb" },
    { skinId: "default_heart",  name: "💖 Heart-Grille Kit",   cost: 25, glb: "models/path_of_sparks/car_default_heart.glb" },
    { skinId: "default_rose",   name: "🌹 Rose-Carved Kit",    cost: 30, glb: "models/path_of_sparks/car_default_rose.glb" },
    { skinId: "default_winged", name: "🪽 Cupid Winged Kit",   cost: 35, glb: "models/path_of_sparks/car_default_winged.glb" }
  ],
  car_rose: [
    { skinId: "rose_stock",     name: "Classic Roadster",      cost: 0,  glb: "models/vehicles/car1.glb" },
    { skinId: "rose_filigree",  name: "👑 Royal Filigree Kit", cost: 30, glb: "models/path_of_sparks/car1_filigree.glb" },
    { skinId: "rose_widebody",  name: "🏎️ GT Widebody Kit",    cost: 35, glb: "models/path_of_sparks/car1_widebody.glb" }
  ],
  car_gold: [
    { skinId: "gold_stock",     name: "Luxury Coupe",          cost: 0,  glb: "models/vehicles/car2.glb" },
    { skinId: "gold_diamond",   name: "💎 Diamond Crest Kit",  cost: 35, glb: "models/path_of_sparks/car2_diamond.glb" }
  ]
};

const Preloaded2DImages = {};
Object.entries(ASSET_MANIFEST).forEach(([k, info]) => { const img = new Image(); img.src = info.png; img.onload = () => { Preloaded2DImages[k] = img; }; });

function saveAppData(syncPeer = true) {
  localStorage.setItem("afterHoursSuiteV2", JSON.stringify(appData));
  document.getElementById("loveCoinsPill").textContent = "🪙 " + appData.coins + " Love Coins";
  const hc = document.getElementById("homeCoinsPill"); if (hc) hc.textContent = "🪙 " + appData.coins;
  document.getElementById("weeklyGoalLabel").textContent = appData.weeklyDone + " of " + appData.weeklyGoal + " connections completed this week — busy days never reset you!";
  document.getElementById("freezeShieldPill").textContent = "🛡️ " + appData.freezeShields + " Freeze Shields";
  evaluateAll204Trophies();
  if (syncPeer && typeof sendNetPacket === "function") sendNetPacket({ type: "APP_DATA", data: appData });
}

function awardCoins(amount, reason) {
  appData.coins += amount;
  appData.stats.coinsEarned = (appData.stats.coinsEarned || 0) + amount;
  saveAppData();
  playTone(780, 0.14);
  showToastBanner("+" + amount + " Love Coins 🪙", reason);
}

function escapeHtml(str) { return String(str).replace(/[&<>"']/g, s => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[s])); }

function switchMainTab(tabId, btnEl) {
  document.querySelectorAll(".tab-view").forEach(el => el.classList.remove("active"));
  document.querySelectorAll(".nav-tab").forEach(el => el.classList.remove("active"));
  document.getElementById(tabId).classList.add("active");
  if (btnEl) btnEl.classList.add("active");
  if (!appData.stats.usedTabs) appData.stats.usedTabs = [];
  if (!appData.stats.usedTabs.includes(tabId)) { appData.stats.usedTabs.push(tabId); evaluateAll204Trophies(); }
}

/* =========================================================
   2. CUSTOMIZE FEATURES, WELCOME WIZARD & PARTNER SYNC
   ========================================================= */
const APP_FEATURES = [
  { key: "todayTab",   label: "❤️ Today & Capacity Sliders", type: "tab", selector: ".nav-tab[onclick*='todayTab']" },
  { key: "myspaceTab", label: "🌟 Our Space (Profile & Wall)", type: "tab", selector: ".nav-tab[onclick*='myspaceTab']" },
  { key: "quizTab",    label: "🧠 Quizzes, Analyzer & Vault", type: "tab", selector: ".nav-tab[onclick*='quizTab']" },
  { key: "gamesTab",   label: "🎲 3D Date Night Games", type: "tab", selector: ".nav-tab[onclick*='gamesTab']" },
  { key: "lifeTab",    label: "📅 Shared Calendar, Grocery & Lists", type: "tab", selector: ".nav-tab[onclick*='lifeTab']" },
  { key: "memoryTab",  label: "📸 Memory Box & Soundtrack", type: "tab", selector: ".nav-tab[onclick*='memoryTab']" },
  { key: "rewardsTab", label: "🏆 Store, 3D Garage & Trophies", type: "tab", selector: ".nav-tab[onclick*='rewardsTab']" },
  { key: "blindCard",  label: "✨ Daily Blind-Reveal Prompt Card", type: "block", selector: "#blindRevealBoxes" },
  { key: "location",   label: "📍 Battery-Saver Place Check-In", type: "block", selector: "#savedPlacesPills" },
  { key: "vaultCard",  label: "🔐 Relationship Vault & Memory Check", type: "block", selector: "#vaultEntriesList" }
];

function openCustomizeModal() {
  document.getElementById("featureToggleList").innerHTML = APP_FEATURES.map(f => {
    const checked = appData.enabledFeatures[f.key] !== false;
    return '<label class="list-row" style="cursor:pointer;"><span>' + f.label + '</span>' +
      '<input type="checkbox" ' + (checked ? 'checked' : '') + ' onchange="appData.enabledFeatures[\'' + f.key + '\']=this.checked;applyFeatureVisibility();saveAppData();" style="width:18px;height:18px;accent-color:var(--accent);" /></label>';
  }).join("");
  document.getElementById("customizeModal").classList.add("open");
}

function applyFeatureVisibility() {
  APP_FEATURES.forEach(f => {
    const enabled = appData.enabledFeatures[f.key] !== false;
    const el = document.querySelector(f.selector);
    if (!el) return;
    if (f.type === "tab") el.style.display = enabled ? "inline-block" : "none";
    else { const c = el.closest(".card"); if (c) c.style.display = enabled ? "block" : "none"; }
  });
}

function openWelcomeWizard() {
  document.getElementById("wizP1Name").value = appData.p1Name !== "Partner 1" ? appData.p1Name : "";
  document.getElementById("wizP2Name").value = appData.p2Name !== "Partner 2" ? appData.p2Name : "";
  if (document.getElementById("wizVaultOptIn")) document.getElementById("wizVaultOptIn").checked = appData.vaultEnabled !== false;
  document.getElementById("welcomeWizardModal").classList.add("open");
}

function finishWelcomeWizard(skipped) {
  if (!skipped) {
    const n1 = document.getElementById("wizP1Name").value.trim(), n2 = document.getElementById("wizP2Name").value.trim();
    if (n1) { appData.p1Name = n1; document.getElementById("p1Input").value = n1; }
    if (n2) { appData.p2Name = n2; document.getElementById("p2Input").value = n2; }
    const preset = document.querySelector('input[name="wizPreset"]:checked')?.value || "all";
    if (preset === "datenight") appData.enabledFeatures = { todayTab: true, myspaceTab: true, quizTab: false, gamesTab: true, lifeTab: false, memoryTab: true, rewardsTab: true, blindCard: true, location: false, vaultCard: false };
    else if (preset === "comms") appData.enabledFeatures = { todayTab: true, myspaceTab: false, quizTab: true, gamesTab: false, lifeTab: false, memoryTab: true, rewardsTab: true, blindCard: true, location: false, vaultCard: true };
    else if (preset === "life") appData.enabledFeatures = { todayTab: true, myspaceTab: false, quizTab: false, gamesTab: false, lifeTab: true, memoryTab: false, rewardsTab: true, blindCard: true, location: true, vaultCard: false };
    else appData.enabledFeatures = { todayTab: true, myspaceTab: true, quizTab: true, gamesTab: true, lifeTab: true, memoryTab: true, rewardsTab: true, blindCard: true, location: true, vaultCard: true };

    appData.vaultEnabled = document.getElementById("wizVaultOptIn")?.checked !== false;
    applyVaultPrivacyState(); syncPartnerNames(); applyFeatureVisibility();
  }
  localStorage.setItem("afterHoursWizardDone", "true");
  saveAppData();
  document.getElementById("welcomeWizardModal").classList.remove("open");
}

function getGeminiEndpoint(apiKey) {
  return "https://" + "generativelanguage.googleapis.com" + "/v1beta/models/gemini-2.0-flash:generateContent?key=" + encodeURIComponent(apiKey);
}

let _sharedGltfLoader = null;
function getGLTFLoader() {
  if (!window.THREE || !THREE.GLTFLoader) return null;
  if (!_sharedGltfLoader) {
    _sharedGltfLoader = new THREE.GLTFLoader();
    if (THREE.DRACOLoader) {
      const draco = new THREE.DRACOLoader();
      draco.setDecoderPath("https://" + "cdn.jsdelivr.net" + "/npm/three@0.128.0/examples/js/libs/draco/");
      _sharedGltfLoader.setDRACOLoader(draco);
    }
  }
  return _sharedGltfLoader;
}

function syncPartnerNames(shouldSave = true) {
  const p1El = document.getElementById("p1Input"), p2El = document.getElementById("p2Input");
  if (shouldSave) {
    appData.p1Name = (p1El?.value || "").trim() || "Partner 1";
    appData.p2Name = (p2El?.value || "").trim() || "Partner 2";
  } else {
    if (p1El) p1El.value = appData.p1Name || "Partner 1";
    if (p2El) p2El.value = appData.p2Name || "Partner 2";
  }
  ["chatSenderSelect", "gratitudeSender", "choreOwner", "calOwner", "calViewerSelect", "repairPartnerSelect", "locActivePartner", "bulletinAuthor"].forEach(id => {
    const s = document.getElementById(id);
    if (s && s.options.length >= 2) { s.options[0].textContent = appData.p1Name; s.options[1].textContent = appData.p2Name; }
  });
  const ll1 = document.getElementById("llP1Label"), ll2 = document.getElementById("llP2Label");
  const at1 = document.getElementById("attP1Label"), at2 = document.getElementById("attP2Label");
  if (ll1) ll1.textContent = appData.p1Name + " Primary:";
  if (ll2) ll2.textContent = appData.p2Name + " Primary:";
  if (at1) at1.textContent = appData.p1Name + " Style:";
  if (at2) at2.textContent = appData.p2Name + " Style:";
  renderBlindReveal(); renderCoupleQuiz(); renderLoveLangReminder(); updateGratitudeUI();
  renderChoreBalancer(); renderBoundaryMatcher(); renderTwoTruths(); renderWishlistRadar();
  renderLocationCard(); renderRewardsShop(); renderMySpace(); renderVaultAndAgreement(); renderScoredProfileQuiz();
  if (shouldSave) saveAppData(true);
}

function exportFullBackupJson() {
  const payload = {
    version: 3,
    exportedAt: new Date().toISOString(),
    appData,
    romanticDeck3D: deck,
    afterHoursChat: chatHistory
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = "AfterHours3D_Full_Backup_" + new Date().toISOString().slice(0, 10) + ".json";
  a.click(); URL.revokeObjectURL(url);
  showToastBanner("💾 Backup Exported", "Saved appData, deck & chat!");
}

function importFullBackupJson(fileInput) {
  const file = fileInput.files && fileInput.files[0]; if (!file) return;
  const r = new FileReader();
  r.onload = e => {
    try {
      const imp = JSON.parse(e.target.result);
      if (imp.appData && typeof imp.appData === "object") {
        appData = { ...appData, ...imp.appData };
        localStorage.setItem("afterHoursSuiteV2", JSON.stringify(appData));
      }
      if (Array.isArray(imp.romanticDeck3D)) {
        deck = imp.romanticDeck3D;
        localStorage.setItem("romanticDeck3D", JSON.stringify(deck));
        broadcastDeckSync();
      }
      if (Array.isArray(imp.afterHoursChat)) {
        chatHistory = imp.afterHoursChat;
        localStorage.setItem("afterHoursChat", JSON.stringify(chatHistory));
      }
      saveAppData(true);
      hydrateAllUI();
      showToastBanner("📂 Backup Restored!", "All data, cards & chat loaded!");
    } catch (err) { alert("Invalid backup JSON file."); }
    fileInput.value = "";
  };
  r.readAsText(file);
}

/* =========================================================
   3. TODAY CHECK-INS, QUIZZES, NUDGES, PAUSE & GRATITUDE JAR
   ========================================================= */
function updateCapacitySliders() {
  appData.p1Mental = Number(document.getElementById("p1MentalSlider").value);
  appData.p1Love   = Number(document.getElementById("p1LoveSlider").value);
  appData.p2Mental = Number(document.getElementById("p2MentalSlider").value);
  appData.p2Love   = Number(document.getElementById("p2LoveSlider").value);
  document.getElementById("p1MentalVal").textContent = appData.p1Mental + "%";
  document.getElementById("p1LoveVal").textContent   = appData.p1Love + "%";
  document.getElementById("p2MentalVal").textContent = appData.p2Mental + "%";
  document.getElementById("p2LoveVal").textContent   = appData.p2Love + "%";
  document.getElementById("p1CapacityAdvice").textContent = appData.p1Mental < 40 ? "Low battery — keep tonight gentle & cozy." : (appData.p1Love < 50 ? "Needs extra reassurance & sweet affection." : "Ready for playful connection & quality time.");
  document.getElementById("p2CapacityAdvice").textContent = appData.p2Mental < 40 ? "Low battery — keep tonight gentle & cozy." : (appData.p2Love < 50 ? "Needs extra reassurance & sweet affection." : "Open to conversation and a relaxed evening.");
  appData.stats.checkIns = (appData.stats.checkIns || 0) + 1;
  saveAppData();
}

function useFreezeShield() {
  if (appData.freezeShields <= 0) return alert("No Freeze Shields left! Unlock more in the Store.");
  appData.freezeShields--; saveAppData();
  alert("Freeze Shield activated! Your weekly connection goal stays protected.");
}

const EXPANDED_FEELING_QUIZZES = {
  mental: [
    { q: "1. How rested and physically energized does your body feel right now?", opts: [{ label: "Exhausted / running on empty", score: 15 }, { label: "A bit tired, need a slow pace", score: 45 }, { label: "Steady and comfortable", score: 75 }, { label: "Fully recharged and energized", score: 100 }] },
    { q: "2. How crowded does your head feel from work, errands, or stress?", opts: [{ label: "Overstimulated / brain is fried", score: 15 }, { label: "Juggling a lot on my mind", score: 45 }, { label: "Mostly clear with minor things", score: 75 }, { label: "Completely calm and present", score: 100 }] },
    { q: "3. How much bandwidth do you have for making decisions tonight?", opts: [{ label: "Zero — please don't make me decide anything", score: 15 }, { label: "Low — keep things simple and cozy", score: 45 }, { label: "Good — up for light fun", score: 75 }, { label: "High — ready for anything!", score: 100 }] },
    { q: "4. How sensitive are you to noise or bright stimulation right now?", opts: [{ label: "Very sensitive — craving quiet comfort", score: 15 }, { label: "Prefer a calm, low-key setting", score: 45 }, { label: "Normal tolerance", score: 75 }, { label: "Up for lively energy and music", score: 100 }] },
    { q: "5. How much patience do you have for heavy conversations today?", opts: [{ label: "Running thin — stick to easy topics", score: 15 }, { label: "Better for light catching up", score: 45 }, { label: "Open to meaningful talks", score: 75 }, { label: "100% present and ready to listen", score: 100 }] },
    { q: "6. Did you get enough breaks, food, and water today?", opts: [{ label: "Neglected myself all day", score: 20 }, { label: "Rushed through the day", score: 50 }, { label: "Took decent care of myself", score: 80 }, { label: "Feeling nourished and balanced", score: 100 }] },
    { q: "7. Overall, what pace feels best for the next few hours?", opts: [{ label: "Total rest / cuddle & recharge", score: 15 }, { label: "Slow, cozy, zero pressure", score: 45 }, { label: "Relaxed quality time together", score: 75 }, { label: "Playful, active, and adventurous", score: 100 }] }
  ],
  loved: [
    { q: "1. How emotionally close have you felt to your partner over the last 48 hours?", opts: [{ label: "Distant — missing us and craving closeness", score: 20 }, { label: "A little disconnected from busy schedules", score: 50 }, { label: "Warm and connected", score: 80 }, { label: "Deeply bonded and overflowing", score: 100 }] },
    { q: "2. How seen, heard, and appreciated have you felt lately?", opts: [{ label: "Unnoticed — could really use extra warmth", score: 20 }, { label: "Somewhat appreciated, wanting a little more", score: 50 }, { label: "Cared for and valued", score: 80 }, { label: "Completely cherished and adored", score: 100 }] },
    { q: "3. How full is your physical affection & sweet-words tank right now?", opts: [{ label: "Running low — need a long hug or sweet words", score: 20 }, { label: "Half-full — ready for quality attention", score: 50 }, { label: "Feeling good and loved", score: 80 }, { label: "100% full and glowing", score: 100 }] },
    { q: "4. How prioritized do you feel compared to work, phones, and chores?", opts: [{ label: "Feeling like last on the list lately", score: 20 }, { label: "Squeezed by obligations", score: 50 }, { label: "Making solid time for each other", score: 80 }, { label: "I feel like your #1 priority", score: 100 }] },
    { q: "5. How safe and comfortable do you feel sharing vulnerable thoughts today?", opts: [{ label: "Guarded or hesitant right now", score: 20 }, { label: "A little shy, warming up", score: 50 }, { label: "Safe and supported", score: 80 }, { label: "Completely open and understood", score: 100 }] },
    { q: "6. How much playful romance or flirtation have we shared recently?", opts: [{ label: "Mostly roommate mode lately", score: 20 }, { label: "A little spark here and there", score: 50 }, { label: "Sweet and affectionate", score: 80 }, { label: "Tons of romance and chemistry!", score: 100 }] },
    { q: "7. What would fill your love tank fastest right now?", opts: [{ label: "Reassurance & undivided attention (tank is low)", score: 25 }, { label: "A thoughtful favor or slow hug", score: 55 }, { label: "Fun date-night energy together", score: 85 }, { label: "Already full — ready to pour into you!", score: 100 }] }
  ]
};

let activeFeelingQuiz = { partner: "p1", type: "mental" };
function openFeelingQuiz(pk, qt) {
  activeFeelingQuiz = { partner: pk, type: qt };
  document.getElementById("fqModalTitle").textContent = (pk === "p1" ? appData.p1Name : appData.p2Name) + " — " + (qt === "mental" ? "🧠 Mental Capacity" : "💖 How Loved I Feel");
  renderFeelingQuizQuestions();
  document.getElementById("feelingQuizModal").classList.add("open");
}
function renderFeelingQuizQuestions() {
  const count = Number(document.getElementById("fqQuestionCount").value) || 5;
  const qs = EXPANDED_FEELING_QUIZZES[activeFeelingQuiz.type].slice(0, count);
  document.getElementById("fqQuestionsContainer").innerHTML = qs.map((item, qIdx) =>
    '<div style="background:#140811;border:1px solid var(--border);border-radius:10px;padding:10px;margin-bottom:8px;"><div style="font-size:0.84rem;font-weight:700;margin-bottom:6px;">' + item.q + '</div>' +
    item.opts.map((opt, oIdx) => '<label style="display:block;font-size:0.8rem;color:var(--muted);padding:3px 0;cursor:pointer;"><input type="radio" name="fq_q_' + qIdx + '" value="' + opt.score + '" ' + (oIdx===2?'checked':'') + ' style="accent-color:var(--accent);margin-right:6px;" />' + opt.label + '</label>').join("") + '</div>'
  ).join("");
}
function applyFeelingQuizScore() {
  const count = Number(document.getElementById("fqQuestionCount").value) || 5;
  const qs = EXPANDED_FEELING_QUIZZES[activeFeelingQuiz.type].slice(0, count);
  let total = 0; qs.forEach((_, i) => { const p = document.querySelector('input[name="fq_q_' + i + '"]:checked'); total += p ? Number(p.value) : 70; });
  const avg = Math.round(total / qs.length);
  document.getElementById(activeFeelingQuiz.partner + (activeFeelingQuiz.type === "mental" ? "MentalSlider" : "LoveSlider")).value = avg;
  updateCapacitySliders(); document.getElementById("feelingQuizModal").classList.remove("open");
  const sn = activeFeelingQuiz.partner === "p1" ? appData.p1Name : appData.p2Name;
  const ml = activeFeelingQuiz.type === "mental" ? "Mental Capacity" : "How Loved I Feel";
  pushSystemChatMessage(activeFeelingQuiz.partner, sn, "🧭 Check-In Heads-Up: My " + ml + " is at " + avg + "%.", "Automatic slider sync shared with your partner!", "checkin");
}

let pauseInterval = null;
function sendThinkingNudge(nudgeText) {
  const sk = (typeof NetSync !== "undefined" && NetSync.role === "guest") ? "p2" : "p1";
  const sn = sk === "p1" ? appData.p1Name : appData.p2Name;
  appData.stats.nudgesSent = (appData.stats.nudgesSent || 0) + 1;
  if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
  pushSystemChatMessage(sk, sn, "💓 Quick Pulse: " + nudgeText, "Small bids for connection keep you close!", "chat");
}
function triggerRelationshipPause() {
  const sk = (typeof NetSync !== "undefined" && NetSync.role === "guest") ? "p2" : "p1";
  const sn = sk === "p1" ? appData.p1Name : appData.p2Name;
  appData.stats.pausesTaken = (appData.stats.pausesTaken || 0) + 1;
  pushSystemChatMessage(sk, sn, "⏸️ Pause / Time-Out: I love you and want to solve this together—taking 20 minutes to cool down so I can show up calmly ❤️", "Healthy self-regulation prevents escalation.", "checkin");
  if (pauseInterval) clearInterval(pauseInterval);
  const banner = document.getElementById("pauseTimerBanner"), label = document.getElementById("pauseCountdownText");
  banner.style.display = "flex"; let rem = 20 * 60;
  const tick = () => {
    label.textContent = String(Math.floor(rem / 60)).padStart(2, "0") + ":" + String(rem % 60).padStart(2, "0");
    if (rem <= 0) { clearInterval(pauseInterval); label.textContent = "00:00 — Ready"; playTone(660, 0.2); }
    rem--;
  };
  tick(); pauseInterval = setInterval(tick, 1000);
}
