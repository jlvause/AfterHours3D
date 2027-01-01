(function () {
  const suites = [
    { name: "Cozy Beginnings", color: "#fda4af", properties: ["First Coffee Date", "Shared Playlist", "Rainy-Day Cuddles"] },
    { name: "Sweetheart Lane", color: "#fb7185", properties: ["Candlelit Dinner", "Sunset Stroll", "The First Kiss"] },
    { name: "Velvet Moments", color: "#c084fc", properties: ["Slow Dance Loft", "Moonlit Balcony", "Rose-Petal Suite"] },
    { name: "Golden Memories", color: "#fbbf24", properties: ["Anniversary Nook", "Memory Lane", "Promise Garden"] },
    { name: "Passion Retreats", color: "#f472b6", properties: ["Satin Escape", "Secret Getaway", "Midnight Embrace"] },
    { name: "Dreamy Destinations", color: "#38bdf8", properties: ["Starlight Cabin", "Oceanfront Hideaway", "Mountain Hearth"] },
    { name: "Intimate Indulgence", color: "#fb923c", properties: ["Champagne Bath", "Silk & Roses", "Private Rooftop"] },
    { name: "Forever Estates", color: "#a3e635", properties: ["Always & Forever", "Lovebird Manor", "Heartstone Villa"] }
  ];
  const specialSpaces = {
    0: { kind: "go", name: "GO", detail: "+50 Love Coins & a lap" },
    2: { kind: "chest", name: "Desire Chest", detail: "A prompt for your journey" },
    5: { kind: "railroad", name: "Love Express", detail: "Romantic railroad" },
    7: { kind: "chance", name: "Passion Chance", detail: "A prompt for your journey" },
    10: { kind: "jail", name: "The Dog House", detail: "Rest for a turn" },
    12: { kind: "utility", name: "Love Letters", detail: "Dice roll × 5 or × 10" },
    15: { kind: "railroad", name: "Date-Night Line", detail: "Romantic railroad" },
    17: { kind: "chest", name: "Desire Chest", detail: "A prompt for your journey" },
    20: { kind: "vacation", name: "Romantic Vacation", detail: "Collect 20–100 coins" },
    22: { kind: "chance", name: "Passion Chance", detail: "A prompt for your journey" },
    25: { kind: "railroad", name: "Moonlight Railway", detail: "Romantic railroad" },
    28: { kind: "utility", name: "Heartbeat Radio", detail: "Dice roll × 5 or × 10" },
    30: { kind: "gotojail", name: "Go to The Dog House", detail: "Go directly to space 10" },
    32: { kind: "chest", name: "Desire Chest", detail: "A prompt for your journey" },
    35: { kind: "railroad", name: "Forever Express", detail: "Romantic railroad" },
    37: { kind: "chance", name: "Passion Chance", detail: "A prompt for your journey" }
  };
  const spaces = new Array(40);
  const propertySpaces = [];
  const railroadSpaces = [5, 15, 25, 35];
  const utilitySpaces = [12, 28];
  const owners = { p1: {}, p2: {} };
  const laps = { p1: 0, p2: 0 };
  const inJail = { p1: false, p2: false };
  let pendingCard = null;
  let originalInit = null;
  let originalLaunchBoard = null;
  let originalRestart = null;

  Object.keys(specialSpaces).forEach(key => { spaces[Number(key)] = specialSpaces[key]; });
  let propertyIndex = 0;
  for (let i = 0; i < 40; i++) {
    if (spaces[i]) continue;
    const suiteIndex = Math.floor(propertyIndex / 3);
    const suitePropertyIndex = propertyIndex % 3;
    const suite = suites[suiteIndex];
    spaces[i] = {
      kind: "property",
      name: suite.properties[suitePropertyIndex],
      suite: suiteIndex,
      color: suite.color,
      detail: suite.name
    };
    propertySpaces.push(i);
    propertyIndex++;
  }

  function tileCoordinates(index) {
    if (index <= 10) return { x: 5 - index, z: 5 };
    if (index <= 20) return { x: -5, z: 5 - (index - 10) };
    if (index <= 30) return { x: -5 + (index - 20), z: -5 };
    return { x: 5, z: -5 + (index - 30) };
  }

  function tilePosition(index) {
    const point = tileCoordinates(index);
    return { x: point.x * 5, z: point.z * 5 };
  }

  function tileSideOffset(index, distance) {
    const previous = tileCoordinates((index + 39) % 40);
    const next = tileCoordinates((index + 1) % 40);
    const directionX = next.x - previous.x;
    const directionZ = next.z - previous.z;
    const length = Math.hypot(directionX, directionZ) || 1;
    return { x: -directionZ / length * distance, z: directionX / length * distance };
  }

  function countOwned(pk, indices) {
    return indices.reduce((count, index) => count + (owners[pk][index] === pk ? 1 : 0), 0);
  }

  function suiteIndices(suiteIndex) {
    return propertySpaces.filter(index => spaces[index].suite === suiteIndex);
  }

  function playerSuiteCount(pk, suiteIndex) {
    return countOwned(pk, suiteIndices(suiteIndex));
  }

  function playerRailroadCount(pk) {
    return countOwned(pk, railroadSpaces);
  }

  function zoneForCount(count) {
    return Math.max(1, Math.min(3, count));
  }

  function setSharedCoins(value, message) {
    appData.coins = Math.max(0, value);
    saveAppData();
    if (message) showToastBanner("🪙 Love Coins", message);
  }

  function buySpace(index, pk, price) {
    const space = spaces[index];
    if (owners.p1[index] || owners.p2[index]) return false;
    if (appData.coins < price) {
      showToastBanner("Not enough Love Coins", "This space costs " + price + " Love Coins.");
      return false;
    }
    if (!confirm("Buy " + space.name + " for " + price + " Love Coins?")) return false;
    owners[pk][index] = pk;
    setSharedCoins(appData.coins - price, "Purchased " + space.name + " for " + price + " coins.");
    return true;
  }

  function cardFromDeck(zone, sexyOnly) {
    const activeCats = Array.isArray(appData.enabledDeckCats) && appData.enabledDeckCats.length
      ? appData.enabledDeckCats
      : ALL_DECK_CATEGORIES.map(category => category.id);
    const pool = deck.filter(card => {
      const cardZone = Number(card.zone) || 1;
      const category = String(card.cat || "connection").toLowerCase();
      const sexyCategory = ["flirty", "foreplay", "erotic", "roleplay", "bdsm"].includes(category);
      return activeCats.includes(category) && cardZone <= zone && (!sexyOnly || sexyCategory);
    });
    const exactZone = pool.filter(card => (Number(card.zone) || 1) === zone);
    const candidates = exactZone.length ? exactZone : pool;
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function queueCard(pk, zone, multiplier, source) {
    const card = cardFromDeck(zone, source === "chance");
    const fallbackPrompts = [
      "Share one affectionate thing you appreciate about your partner.",
      "Plan a playful, mutually comfortable moment together this week.",
      "Choose a romantic idea you would both enjoy and talk about it."
    ];
    const selected = card || {
      title: source === "chance" ? "Passion Prompt" : "Desire Prompt",
      prompt: fallbackPrompts[Math.min(zone - 1, fallbackPrompts.length - 1)],
      zone
    };
    pendingCard = {
      player: pk,
      zone,
      multiplier,
      title: String(selected.title || "Romantic Card"),
      prompt: String(selected.prompt || ""),
      completed: false
    };
    renderPanel();
    showToastBanner("🃏 " + pendingCard.title, "Zone " + zone + " prompt is ready.");
  }

  function completeCard() {
    if (!pendingCard || pendingCard.completed) return;
    pendingCard.completed = true;
    const reward = 10 * pendingCard.zone * pendingCard.multiplier;
    awardCoins(reward, "Completed " + pendingCard.title + " (Zone " + pendingCard.zone + ")!");
    renderPanel();
  }

  function renderPanel() {
    const panel = document.getElementById("boardControlsPanel");
    if (!panel || game.mode !== "monopoly") return;
    panel.style.display = "block";
    const railroadStatus = railroadSpaces.map(index => {
      const owner = owners.p1[index] || owners.p2[index];
      return spaces[index].name + (owner ? " — " + game[owner].name : " — open");
    }).join(" · ");
    const suiteStatus = suites.map((suite, index) => {
      return suite.name + ": " + playerSuiteCount("p1", index) + "/3 " + game.p1.name + " · " +
        playerSuiteCount("p2", index) + "/3 " + game.p2.name;
    }).join("<br>");
    const prompt = pendingCard
      ? '<div style="border-top:1px solid #553047;margin-top:8px;padding-top:8px;"><strong style="color:#fda4af;">Zone ' +
        pendingCard.zone + " · " + escapeHtml(pendingCard.title) + '</strong><div style="margin:5px 0;">' +
        escapeHtml(pendingCard.prompt) + '</div><button class="btn btn-gold" ' +
        (pendingCard.completed ? "disabled" : 'onclick="completeRomanticMonopolyCard()"') + ">" +
        (pendingCard.completed ? "Card Completed ✓" : "Card Completed (+" + (10 * pendingCard.zone * pendingCard.multiplier) + " 🪙)") +
        "</button></div>"
      : "";
    panel.innerHTML = '<strong style="color:#fbbf24;">💖 Romantic Estates</strong>' +
      '<div style="font-size:0.78rem;margin-top:4px;">Laps: ' + escapeHtml(game.p1.name) + " " + laps.p1 +
      " · " + escapeHtml(game.p2.name) + " " + laps.p2 +
      " · The Dog House: " + (inJail.p1 ? escapeHtml(game.p1.name) + " " : "") +
      (inJail.p2 ? escapeHtml(game.p2.name) : (!inJail.p1 ? "empty" : "")) + "</div>" +
      '<details style="font-size:0.74rem;margin-top:6px;"><summary>Properties & railroads</summary><div style="margin-top:5px;">' +
      suiteStatus + "<br><strong>Railroads:</strong> " + escapeHtml(railroadStatus) +
      "</div></details>" + prompt;
  }

  function finishTurn(pk, message) {
    game.turn = pk === "p1" ? "p2" : "p1";
    const indicator = document.getElementById("turnIndicator");
    if (indicator) indicator.textContent = "Turn: " + game[game.turn].name;
    const result = document.getElementById("spinResult");
    if (result && message) result.textContent = message;
    renderPanel();
  }

  function handleLanding(pk, index, roll) {
    const space = spaces[index];
    if (space.kind === "go") {
      return;
    }
    if (space.kind === "gotojail") {
      game[pk].pos = Math.floor(game[pk].pos / 40) * 40 + 10;
      inJail[pk] = true;
      showToastBanner("🐕 The Dog House", game[pk].name + " goes directly to space 10.");
      return;
    }
    if (space.kind === "jail") {
      showToastBanner("🐕 The Dog House", game[pk].name + " is just visiting.");
      return;
    }
    if (space.kind === "vacation") {
      const reward = 20 + Math.floor(Math.random() * 81);
      awardCoins(reward, "Romantic Vacation windfall!");
      return;
    }
    if (space.kind === "property") {
      const ownedBy = owners.p1[index] || owners.p2[index];
      if (!ownedBy) {
        buySpace(index, pk, 20 + (space.suite * 5));
      } else if (ownedBy !== pk) {
        const rent = 5 * playerSuiteCount(ownedBy, space.suite);
        if (rent > 0) setSharedCoins(appData.coins - rent, "Paid " + rent + " Love Coins in rent to " + game[ownedBy].name + ".");
      }
      queueCard(pk, zoneForCount(playerSuiteCount(pk, space.suite)), 1, "property");
      return;
    }
    if (space.kind === "railroad") {
      if (!owners.p1[index] && !owners.p2[index]) buySpace(index, pk, 30);
      const ownedCount = playerRailroadCount(pk);
      const zone = zoneForCount(ownedCount);
      queueCard(pk, zone, ownedCount === 4 ? 2 : 1, "railroad");
      return;
    }
    if (space.kind === "utility") {
      if (!owners.p1[index] && !owners.p2[index]) {
        buySpace(index, pk, 30);
      } else if ((owners.p1[index] || owners.p2[index]) !== pk) {
        const utilityOwner = owners.p1[index] || owners.p2[index];
        const ownsBoth = utilitySpaces.every(utility => owners[utilityOwner][utility] === utilityOwner);
        const payout = roll * (ownsBoth ? 10 : 5);
        setSharedCoins(appData.coins - payout, "Utility charge: " + roll + " × " + (ownsBoth ? 10 : 5) + " = " + payout + " Love Coins.");
      }
      return;
    }
    if (space.kind === "chance" || space.kind === "chest") {
      const zone = zoneForCount(laps[pk] + 1);
      queueCard(pk, zone, 1, "chance");
    }
  }

  function handleMonopolyRoll() {
    const pk = game.turn || "p1";
    if (inJail[pk]) {
      inJail[pk] = false;
      finishTurn(pk, "🐕 " + game[pk].name + " spent a turn in The Dog House.");
      return;
    }
    const roll = Math.floor(Math.random() * 6) + 1;
    const previousPosition = game[pk].pos;
    const nextPosition = previousPosition + roll;
    const completedLaps = Math.floor(nextPosition / 40) - Math.floor(previousPosition / 40);
    game[pk].pos = nextPosition;
    if (completedLaps > 0) {
      laps[pk] += completedLaps;
      awardCoins(50 * completedLaps, "Passed GO! Lap " + laps[pk] + ".");
    }
    appData.stats.rolls = (appData.stats.rolls || 0) + 1;
    saveAppData();
    const index = game[pk].pos % 40;
    const label = spaces[index].name;
    const result = document.getElementById("spinResult");
    if (result) result.textContent = "🎲 Rolled " + roll + " · " + label;
    playTone(600, 0.14);
    handleLanding(pk, index, roll);
    finishTurn(pk, "🎲 Rolled " + roll + " · " + label);
  }

  function createTileTexture(space, index) {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 768;
    const context = canvas.getContext("2d");
    const colors = {
      go: "#fbbf24", chest: "#c084fc", chance: "#fb7185", railroad: "#38bdf8",
      utility: "#34d399", jail: "#f97316", gotojail: "#ef4444", vacation: "#f472b6"
    };
    const fill = space.kind === "property" ? space.color : (colors[space.kind] || "#f9a8d4");
    context.fillStyle = "#160b17";
    context.fillRect(0, 0, 768, 768);
    context.fillStyle = fill;
    context.fillRect(14, 14, 740, 740);
    context.fillStyle = "#120a14";
    context.fillRect(27, 27, 714, 714);
    context.strokeStyle = fill;
    context.lineWidth = 10;
    context.strokeRect(34, 34, 700, 700);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#fff";
    context.font = "bold 34px sans-serif";
    context.fillText(String(index).padStart(2, "0") + " · " + space.kind.toUpperCase(), 384, 95, 660);
    const words = space.name.split(/\s+/);
    const lines = [];
    let line = "";
    words.forEach(word => {
      const candidate = line ? line + " " + word : word;
      if (context.measureText(candidate).width > 650 && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    });
    if (line) lines.push(line);
    context.fillStyle = "#fff";
    context.font = "bold 72px sans-serif";
    const lineHeight = 80;
    const firstLineY = 345 - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((text, lineIndex) => context.fillText(text, 384, firstLineY + lineIndex * lineHeight, 660));
    context.fillStyle = "#fce7f3";
    context.font = "bold 40px sans-serif";
    context.fillText(space.detail || "", 384, 535, 650);
    const price = space.kind === "property" ? 20 + space.suite * 5 : (space.kind === "railroad" || space.kind === "utility" ? 30 : 0);
    if (price) {
      context.fillStyle = "#fbbf24";
      context.font = "bold 50px sans-serif";
      context.fillText("PRICE " + price + " LOVE COINS", 384, 655, 660);
    }
    return new THREE.CanvasTexture(canvas);
  }

  function addPlayerToken(pk, color) {
    const holder = new THREE.Group();
    const token = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.82, 1),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.28, metalness: 0.55, roughness: 0.24 })
    );
    token.position.y = 0.8;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.02, 0.09, 10, 28),
      new THREE.MeshStandardMaterial({ color: 0xfff1f2, emissive: color, emissiveIntensity: 0.45 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.17;
    holder.add(token, halo);
    Engine3D.boardGroup.add(holder);
    Engine3D.carMeshes[pk] = holder;
  }

  function renderMonopoly3D() {
    let canvas = document.getElementById("realistic3dCanvas");
    if (!canvas || !window.THREE_READY) return;
    canvas = replaceFallbackBoardCanvas(canvas);
    Engine3D.driverCam = false;
    Engine3D.bindBoardOrbitControls(canvas);
    if (!Engine3D.renderer) Engine3D.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    Engine3D.renderer.setSize(canvas.clientWidth || 600, canvas.clientHeight || 420, false);
    Engine3D.scene = new THREE.Scene();
    const scene = Engine3D.scene;
    Engine3D.scene.background = new THREE.Color(0x08070b);
    Engine3D.scene.fog = new THREE.Fog(0x08070b, 95, 155);
    Engine3D.boardGroup = new THREE.Group();
    Engine3D.scene.add(Engine3D.boardGroup);

    const floorGeometry = new THREE.PlaneGeometry(120, 120);
    floorGeometry.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(
      floorGeometry,
      new THREE.MeshStandardMaterial({ color: 0x100d13, roughness: 0.92, metalness: 0.08 })
    );
    floor.position.y = -0.05;
    Engine3D.scene.add(floor);
    Engine3D.scene.add(new THREE.AmbientLight(0xffe4e6, 0.85));
    const light = new THREE.DirectionalLight(0xfff1f2, 1.4);
    light.position.set(-15, 35, 18);
    Engine3D.scene.add(light);
    const rimLight = new THREE.PointLight(0xfb7185, 450, 90);
    rimLight.position.set(0, 16, 0);
    Engine3D.scene.add(rimLight);

    const tileSize = 4.75;
    spaces.forEach((space, index) => {
      const point = tilePosition(index);
      const tileMaterial = new THREE.MeshStandardMaterial({
        map: createTileTexture(space, index),
        roughness: 0.72,
        metalness: 0.08,
        emissive: space.kind === "property" ? new THREE.Color(space.color) : new THREE.Color(0x2a1325),
        emissiveIntensity: 0.12
      });
      const tile = new THREE.Mesh(new THREE.BoxGeometry(tileSize, 0.28, tileSize), tileMaterial);
      tile.position.set(point.x, 0.09, point.z);
      Engine3D.boardGroup.add(tile);
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(tileSize - 0.18, tileSize - 0.18),
        new THREE.MeshBasicMaterial({ map: tileMaterial.map, transparent: false })
      );
      label.rotation.x = -Math.PI / 2;
      label.position.set(point.x, 0.241, point.z);
      Engine3D.boardGroup.add(label);
    });

    addPlayerToken("p1", 0xfb7185);
    addPlayerToken("p2", 0xfbbf24);
    const aspect = (canvas.clientWidth || 600) / (canvas.clientHeight || 420);
    Engine3D.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 220);
    if (typeof observeBoardCanvasSize === "function") observeBoardCanvasSize(canvas);
    const status = document.getElementById("stageStatusText");
    if (status) status.textContent = "Romantic Estates · 40 spaces · drag to orbit, scroll to zoom";
    const subStatus = document.getElementById("stageSubText");
    if (subStatus) subStatus.textContent = "Pass GO for +50 Love Coins";
    const frame = () => {
      if (game.mode !== "monopoly" || Engine3D.scene !== scene) return;
      ["p1", "p2"].forEach((pk, playerIndex) => {
        const token = Engine3D.carMeshes[pk];
        if (!token) return;
        const index = game[pk].pos % 40;
        const point = tilePosition(index);
        const offset = game.p1.pos % 40 === game.p2.pos % 40
          ? tileSideOffset(index, playerIndex === 0 ? -0.9 : 0.9)
          : { x: 0, z: 0 };
        token.position.set(point.x + offset.x, 0, point.z + offset.z);
        token.rotation.y += 0.018;
      });
      const verticalFovTangent = Math.tan(42 * Math.PI / 360);
      const currentAspect = (canvas.clientWidth || 600) / (canvas.clientHeight || 420);
      const distance = Math.max(82, 56 / (2 * verticalFovTangent * Math.max(currentAspect, 0.35))) / Engine3D.cam.zoom;
      Engine3D.camera.position.set(
        Math.sin(Engine3D.cam.yaw) * Math.cos(Engine3D.cam.pitch) * distance,
        Math.sin(Engine3D.cam.pitch) * distance,
        Math.cos(Engine3D.cam.yaw) * Math.cos(Engine3D.cam.pitch) * distance
      );
      Engine3D.camera.lookAt(0, 0, 0);
      Engine3D.renderer.render(Engine3D.scene, Engine3D.camera);
      requestAnimationFrame(frame);
    };
    frame();
  }

  function renderMonopolyFallback() {
    const canvas = document.getElementById("realistic3dCanvas");
    if (!canvas) return;
    canvas.dataset.fallback2d = "true";
    const context = canvas.getContext("2d");
    canvas.width = canvas.clientWidth || 600;
    canvas.height = canvas.clientHeight || 420;
    const draw = () => {
      if (game.mode !== "monopoly") return;
      const width = canvas.width;
      const height = canvas.height;
      const unit = Math.min(width, height) * 0.075;
      const centerX = width / 2;
      const centerY = height / 2;
      context.fillStyle = "#100d13";
      context.fillRect(0, 0, width, height);
      context.fillStyle = "#241422";
      context.fillRect(centerX - unit * 5.7, centerY - unit * 5.7, unit * 11.4, unit * 11.4);
      spaces.forEach((space, index) => {
        const point = tileCoordinates(index);
        const x = centerX + point.x * unit;
        const y = centerY + point.z * unit;
        context.fillStyle = space.kind === "property" ? space.color : "#f9a8d4";
        context.fillRect(x - unit * 0.46, y - unit * 0.46, unit * 0.92, unit * 0.92);
        context.fillStyle = "#180d18";
        context.font = "bold " + Math.max(8, unit * 0.2) + "px sans-serif";
        context.textAlign = "center";
        context.fillText(index + " " + space.name, x, y, unit * 0.88);
      });
      ["p1", "p2"].forEach((pk, playerIndex) => {
        const index = game[pk].pos % 40;
        const point = tileCoordinates(index);
        const offset = game.p1.pos % 40 === game.p2.pos % 40
          ? tileSideOffset(index, playerIndex === 0 ? -0.18 : 0.18)
          : { x: 0, z: 0 };
        context.fillStyle = playerIndex === 0 ? "#fb7185" : "#fbbf24";
        context.beginPath();
        context.arc(centerX + (point.x + offset.x) * unit, centerY + (point.z + offset.z) * unit, unit * 0.15, 0, Math.PI * 2);
        context.fill();
      });
      requestAnimationFrame(draw);
    };
    const status = document.getElementById("stageStatusText");
    if (status) status.textContent = "Romantic Estates · 2D fallback · 40 spaces";
    draw();
  }

  function resetMonopolyState() {
    owners.p1 = {};
    owners.p2 = {};
    laps.p1 = 0;
    laps.p2 = 0;
    inJail.p1 = false;
    inJail.p2 = false;
    pendingCard = null;
    game.p1.pos = 0;
    game.p2.pos = 0;
  }

  window.completeRomanticMonopolyCard = completeCard;
  function installMonopolyEngineOverride() {
    const engine3D = window.Engine3D;
    if (!engine3D) return;
    if (engine3D.init && engine3D.init.romanticMonopolyOverride) return;
    originalInit = engine3D.init;
    const monopolyInit = function () {
      if (game.mode !== "monopoly") {
        const panel = document.getElementById("boardControlsPanel");
        if (panel) panel.style.display = "none";
        return originalInit.apply(this, arguments);
      }
      renderPanel();
      if (window.THREE_READY) renderMonopoly3D();
      else renderMonopolyFallback();
    };
    monopolyInit.romanticMonopolyOverride = true;
    engine3D.init = monopolyInit;
  }
  if (window.Engine3D) installMonopolyEngineOverride();
  else document.addEventListener("DOMContentLoaded", installMonopolyEngineOverride, { once: true });

  let launchBoardWait = null;
  function installLaunchBoardOverride() {
    if (typeof window.launchBoard !== "function") {
      if (launchBoardWait === null) launchBoardWait = window.setInterval(installLaunchBoardOverride, 50);
      return;
    }
    if (launchBoardWait !== null) {
      window.clearInterval(launchBoardWait);
      launchBoardWait = null;
    }
    originalLaunchBoard = window.launchBoard;
    window.launchBoard = function (mode) {
      if (mode === "monopoly") resetMonopolyState();
      if (!window.THREE_READY && typeof loadDependencies === "function") {
        const launchContext = this;
        const launchArguments = arguments;
        loadDependencies(() => originalLaunchBoard.apply(launchContext, launchArguments));
        return;
      }
      return originalLaunchBoard.apply(this, arguments);
    };
  }
  installLaunchBoardOverride();

  let restartBoardWait = null;
  function installRestartBoardOverride() {
    if (typeof window.restartActiveBoard !== "function") {
      if (restartBoardWait === null) restartBoardWait = window.setInterval(installRestartBoardOverride, 50);
      return;
    }
    if (restartBoardWait !== null) {
      window.clearInterval(restartBoardWait);
      restartBoardWait = null;
    }
    originalRestart = window.restartActiveBoard;
    window.restartActiveBoard = function () {
      if (game.mode === "monopoly") resetMonopolyState();
      return originalRestart.apply(this, arguments);
    };
  }
  installRestartBoardOverride();

  const originalPrimaryAction = handlePrimaryAction;
  window.handlePrimaryAction = function () {
    if (game.mode === "monopoly") return handleMonopolyRoll();
    return originalPrimaryAction.apply(this, arguments);
  };
})();
