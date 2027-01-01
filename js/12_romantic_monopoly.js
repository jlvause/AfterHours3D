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

  function architectureMaterial(color, roughness, metalness) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: roughness === undefined ? 0.72 : roughness,
      metalness: metalness === undefined ? 0.02 : metalness
    });
  }

  function addArchitecturePart(parent, geometry, material, x, y, z, rotationY) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    if (rotationY) mesh.rotation.y = rotationY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function createArchitectureFallback(style, color, label) {
    const group = new THREE.Group();
    const wall = architectureMaterial(style === "hotel" ? 0xf2d9c8 : 0xf5e7d4);
    const trim = architectureMaterial(color, 0.48, 0.12);
    const roof = architectureMaterial(style === "hotel" ? 0x43233b : 0x5d3049, 0.58);
    const glass = architectureMaterial(0x9bd8e8, 0.24, 0.18);
    const dark = architectureMaterial(0x321a2b, 0.68);
    const gold = architectureMaterial(0xf6c868, 0.35, 0.42);
    const width = style === "hotel" ? 2.75 : (style === "house" ? 2.5 : 3.1);
    const floors = style === "hotel" ? 4 : (style === "house" ? 1 : 2);
    const floorHeight = style === "hotel" ? 0.76 : 0.88;
    const bodyHeight = floors * floorHeight;

    addArchitecturePart(group, new THREE.BoxGeometry(width + 0.32, 0.22, 2.55), dark, 0, 0.11, 0);
    addArchitecturePart(group, new THREE.BoxGeometry(width + 0.12, bodyHeight, 2.28), wall, 0, 0.22 + bodyHeight / 2, 0);
    addArchitecturePart(group, new THREE.BoxGeometry(width + 0.34, 0.15, 2.48), trim, 0, 0.22 + bodyHeight, 0);

    if (style === "hotel") {
      addArchitecturePart(group, new THREE.BoxGeometry(width + 0.5, 0.22, 2.65), roof, 0, 0.33 + bodyHeight, 0);
      addArchitecturePart(group, new THREE.BoxGeometry(1.05, 0.5, 0.18), gold, 0, 0.42 + bodyHeight, 1.34);
    } else {
      const roofMesh = addArchitecturePart(group, new THREE.ConeGeometry(width * 0.78, 1.18, 4), roof, 0, 0.55 + bodyHeight, 0, Math.PI / 4);
      roofMesh.scale.z = 0.82;
      addArchitecturePart(group, new THREE.BoxGeometry(width + 0.46, 0.12, 2.62), trim, 0, 0.27 + bodyHeight, 0);
      if (style !== "house") {
        addArchitecturePart(group, new THREE.BoxGeometry(0.55, 1.05, 1.1), wall, -width * 0.55, 0.72, -0.18);
        addArchitecturePart(group, new THREE.ConeGeometry(0.52, 0.72, 4), roof, -width * 0.55, 1.58, -0.18, Math.PI / 4);
      }
    }

    for (let floor = 0; floor < floors; floor++) {
      const y = 0.42 + floor * floorHeight;
      const windowCount = style === "hotel" ? 3 : 2;
      for (let windowIndex = 0; windowIndex < windowCount; windowIndex++) {
        const x = windowCount === 3 ? (windowIndex - 1) * 0.78 : (windowIndex === 0 ? -0.68 : 0.68);
        addArchitecturePart(group, new THREE.BoxGeometry(0.43, 0.48, 0.08), trim, x, y, 1.18);
        addArchitecturePart(group, new THREE.BoxGeometry(0.31, 0.36, 0.1), glass, x, y, 1.235);
        addArchitecturePart(group, new THREE.BoxGeometry(0.35, 0.045, 0.13), gold, x, y - 0.23, 1.25);
        addArchitecturePart(group, new THREE.BoxGeometry(0.035, 0.38, 0.04), trim, x, y, 1.29);
      }
    }

    addArchitecturePart(group, new THREE.BoxGeometry(0.54, 1.02, 0.12), dark, 0, 0.72, 1.2);
    addArchitecturePart(group, new THREE.BoxGeometry(0.38, 0.82, 0.08), trim, 0, 0.72, 1.28);
    addArchitecturePart(group, new THREE.SphereGeometry(0.055, 10, 8), gold, 0.13, 0.72, 1.34);
    if (style !== "house") {
      [-1, 1].forEach(side => {
        const column = addArchitecturePart(group, new THREE.CylinderGeometry(0.09, 0.12, 1.48, 10), gold, side * 0.48, 0.99, 1.42);
        column.position.y = 0.99;
        addArchitecturePart(group, new THREE.BoxGeometry(0.23, 0.12, 0.23), trim, side * 0.48, 1.77, 1.42);
        addArchitecturePart(group, new THREE.BoxGeometry(0.23, 0.12, 0.23), trim, side * 0.48, 0.21, 1.42);
      });
    }
    if (label) {
      const signCanvas = document.createElement("canvas");
      signCanvas.width = 512;
      signCanvas.height = 128;
      const context = signCanvas.getContext("2d");
      context.fillStyle = "#281323";
      context.fillRect(0, 0, signCanvas.width, signCanvas.height);
      context.strokeStyle = "#f6c868";
      context.lineWidth = 8;
      context.strokeRect(5, 5, 502, 118);
      context.fillStyle = "#fff7ed";
      context.font = "bold 46px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(label.toUpperCase(), 256, 64, 470);
      const sign = addArchitecturePart(
        group,
        new THREE.PlaneGeometry(1.55, 0.39),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas), side: THREE.DoubleSide }),
        0,
        0.22 + bodyHeight + (style === "hotel" ? 0.25 : 0.55),
        0.08
      );
      sign.rotation.x = -0.12;
    }
    return group;
  }

  function createLandmarkFallback(kind, color, label) {
    const group = new THREE.Group();
    const stone = architectureMaterial(0xf0d6df, 0.58, 0.08);
    const trim = architectureMaterial(color || 0xfb7185, 0.42, 0.18);
    const gold = architectureMaterial(0xf6c868, 0.3, 0.48);
    const dark = architectureMaterial(0x351b2b, 0.7);
    const glass = architectureMaterial(0x94d8e8, 0.22, 0.24);

    if (kind === "fountain") {
      addArchitecturePart(group, new THREE.CylinderGeometry(2.15, 2.3, 0.34, 12), trim, 0, 0.17, 0);
      addArchitecturePart(group, new THREE.CylinderGeometry(1.82, 1.98, 0.2, 12), stone, 0, 0.42, 0);
      addArchitecturePart(group, new THREE.CylinderGeometry(0.28, 0.46, 1.85, 10), gold, 0, 1.37, 0);
      addArchitecturePart(group, new THREE.CylinderGeometry(1.05, 0.7, 0.18, 12), trim, 0, 2.3, 0);
      addArchitecturePart(group, new THREE.SphereGeometry(0.62, 16, 12), glass, 0, 2.78, 0);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        addArchitecturePart(group, new THREE.SphereGeometry(0.16, 12, 10), gold, Math.cos(angle) * 1.55, 0.58, Math.sin(angle) * 1.55);
      }
    } else if (kind === "heart") {
      addArchitecturePart(group, new THREE.CylinderGeometry(2.05, 2.3, 0.38, 8), dark, 0, 0.19, 0);
      addArchitecturePart(group, new THREE.CylinderGeometry(1.72, 1.92, 0.28, 8), gold, 0, 0.52, 0);
      addArchitecturePart(group, new THREE.BoxGeometry(0.72, 2.6, 0.72), stone, 0, 1.95, 0);
      addArchitecturePart(group, new THREE.BoxGeometry(1.55, 0.24, 1.55), trim, 0, 3.28, 0);
      const heart = addArchitecturePart(group, new THREE.OctahedronGeometry(1.08, 2), trim, 0, 4.45, 0);
      heart.scale.set(1, 0.9, 0.58);
      heart.rotation.z = Math.PI;
      addArchitecturePart(group, new THREE.TorusGeometry(1.48, 0.075, 10, 36), gold, 0, 4.4, 0).rotation.x = Math.PI / 2;
    } else if (kind === "go") {
      addArchitecturePart(group, new THREE.BoxGeometry(3.8, 0.28, 0.7), dark, 0, 0.14, 0);
      [-1.35, 1.35].forEach(x => {
        addArchitecturePart(group, new THREE.BoxGeometry(0.32, 2.5, 0.38), stone, x, 1.4, 0);
        addArchitecturePart(group, new THREE.BoxGeometry(0.58, 0.22, 0.58), gold, x, 2.72, 0);
      });
      addArchitecturePart(group, new THREE.BoxGeometry(3.25, 0.38, 0.48), trim, 0, 2.85, 0);
      addArchitecturePart(group, new THREE.TorusGeometry(0.62, 0.1, 10, 28), gold, 0, 3.48, 0).rotation.x = Math.PI / 2;
    } else if (kind === "jail") {
      addArchitecturePart(group, new THREE.BoxGeometry(3.45, 2.65, 2.55), stone, 0, 1.34, 0);
      addArchitecturePart(group, new THREE.ConeGeometry(2.15, 1.3, 4), trim, 0, 3.25, 0, Math.PI / 4);
      addArchitecturePart(group, new THREE.BoxGeometry(1.05, 1.45, 0.16), dark, 0, 0.92, 1.34);
      [-0.28, 0, 0.28].forEach(x => addArchitecturePart(group, new THREE.CylinderGeometry(0.035, 0.035, 1.35, 8), gold, x, 0.92, 1.45));
      [-1, 1].forEach(x => addArchitecturePart(group, new THREE.BoxGeometry(0.5, 0.65, 0.08), glass, x, 1.85, 1.32));
    } else if (kind === "vacation") {
      addArchitecturePart(group, new THREE.CylinderGeometry(2.1, 2.25, 0.32, 10), stone, 0, 0.16, 0);
      addArchitecturePart(group, new THREE.CylinderGeometry(1.55, 1.7, 0.3, 10), trim, 0, 0.44, 0);
      for (let i = 0; i < 6; i++) {
        const angle = i * Math.PI / 3;
        const x = Math.cos(angle) * 1.25;
        const z = Math.sin(angle) * 1.25;
        addArchitecturePart(group, new THREE.CylinderGeometry(0.08, 0.12, 2.65, 10), gold, x, 1.75, z);
      }
      addArchitecturePart(group, new THREE.CylinderGeometry(1.85, 1.9, 0.24, 10), trim, 0, 3.13, 0);
      addArchitecturePart(group, new THREE.ConeGeometry(2.1, 1.25, 8), gold, 0, 3.82, 0);
    } else {
      addArchitecturePart(group, new THREE.CylinderGeometry(1.9, 2.1, 0.3, 12), stone, 0, 0.15, 0);
      addArchitecturePart(group, new THREE.ConeGeometry(1.75, 2.2, 8), trim, 0, 1.35, 0);
      addArchitecturePart(group, new THREE.SphereGeometry(0.5, 14, 12), gold, 0, 2.7, 0);
    }

    if (label) {
      const signCanvas = document.createElement("canvas");
      signCanvas.width = 512;
      signCanvas.height = 128;
      const context = signCanvas.getContext("2d");
      context.fillStyle = "#281323";
      context.fillRect(0, 0, 512, 128);
      context.strokeStyle = "#f6c868";
      context.lineWidth = 8;
      context.strokeRect(5, 5, 502, 118);
      context.fillStyle = "#fff7ed";
      context.font = "bold 46px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(label.toUpperCase(), 256, 64, 470);
      const sign = addArchitecturePart(
        group,
        new THREE.PlaneGeometry(2.25, 0.56),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(signCanvas), side: THREE.DoubleSide }),
        0,
        kind === "go" ? 2.85 : 2.05,
        1.56
      );
      sign.rotation.x = -0.12;
    }
    return group;
  }

  function addBoardArchitecture(parent, scene, path, position, yaw, targetSize, fallback) {
    const anchor = new THREE.Group();
    anchor.position.set(position.x, position.y || 0.25, position.z);
    anchor.rotation.y = yaw || 0;
    parent.add(anchor);
    anchor.add(fallback);

    const loader = typeof getGLTFLoader === "function" ? getGLTFLoader() : null;
    if (!loader) return;
    try {
      loader.load(path, gltf => {
        if (Engine3D.scene !== scene || !anchor.parent || !gltf || !gltf.scene) return;
        const model = gltf.scene;
        const bounds = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        bounds.getSize(size);
        const maxDimension = Math.max(size.x, size.y, size.z) || 1;
        model.scale.setScalar(targetSize / maxDimension);
        const scaledBounds = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        scaledBounds.getCenter(center);
        model.position.set(-center.x, -scaledBounds.min.y, -center.z);
        model.traverse(child => {
          if (child.isMesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        anchor.remove(fallback);
        anchor.add(model);
      }, undefined, () => {
        if (Engine3D.scene !== scene) return;
      });
    } catch (error) {
      if (Engine3D.scene !== scene) return;
      console.warn("Romantic Monopoly model could not be loaded:", path, error);
    }
  }

  function addRomanticMonopolyArchitecture(scene) {
    const board = Engine3D.boardGroup;
    const propertyModels = [
      "./models/buildings/building_small_1.glb",
      "./models/buildings/building_medium_2_001.glb",
      "./models/buildings/building_large_2.glb",
      "./models/buildings/pixellabs_abandoned_house_3642.glb",
      "./models/buildings/pixellabs_fantasy_house_3d_2879.glb",
      "./models/buildings/pixellabs_fantasy_tower_3d_model_2690.glb",
      "./models/buildings/pixellabs_floating_house_3416.glb",
      "./models/buildings/pixellabs_shrine_3763.glb"
    ];
    const cornerModels = {
      0: { path: "./models/romantic_monopoly/corners/go.glb", style: "go", label: "GO" },
      10: { path: "./models/romantic_monopoly/corners/dog_house.glb", style: "jail", label: "Dog House" },
      20: { path: "./models/romantic_monopoly/corners/vacation.glb", style: "vacation", label: "Vacation" },
      30: { path: "./models/romantic_monopoly/corners/go_to_jail.glb", style: "jail", label: "Go to Jail" }
    };

    spaces.forEach((space, index) => {
      if (space.kind !== "property") return;
      const point = tilePosition(index);
      const offset = tileSideOffset(index, 1.32);
      const outwardX = -offset.x;
      const outwardZ = -offset.z;
      const yaw = Math.atan2(outwardX, outwardZ);
      addBoardArchitecture(
        board,
        scene,
        propertyModels[space.suite],
        { x: point.x + offset.x, y: 0.24, z: point.z + offset.z },
        yaw,
        3.05,
        createArchitectureFallback("estate", Number(space.color.replace("#", "0x")), space.name)
      );
    });

    Object.keys(cornerModels).forEach(key => {
      const index = Number(key);
      const landmark = cornerModels[index];
      const point = tilePosition(index);
      const inward = tileSideOffset(index, 1.05);
      addBoardArchitecture(
        board,
        scene,
        landmark.path,
        { x: point.x + inward.x, y: 0.24, z: point.z + inward.z },
        Math.atan2(-point.x, -point.z),
        4.25,
        createLandmarkFallback(landmark.style, 0xfb7185, landmark.label)
      );
    });

    addArchitecturePart(board, new THREE.CylinderGeometry(10.2, 10.8, 0.32, 32), architectureMaterial(0x2a1726), 0, 0.18, 0);
    addArchitecturePart(board, new THREE.CylinderGeometry(9.7, 10, 0.12, 32), architectureMaterial(0x573047, 0.52), 0, 0.4, 0);
    addBoardArchitecture(
      board,
      scene,
      "./models/romantic_monopoly/landmarks/heart_monument.glb",
      { x: 0, y: 0.48, z: 0 },
      0,
      6.2,
      createLandmarkFallback("heart", 0xfb7185, "Love")
    );
    addBoardArchitecture(
      board,
      scene,
      "./models/romantic_monopoly/landmarks/rose_fountain.glb",
      { x: 0, y: 0.45, z: -6.9 },
      0,
      4.1,
      createLandmarkFallback("fountain", 0xc084fc, "Rose Fountain")
    );
    addBoardArchitecture(
      board,
      scene,
      "./models/house/mansion.glb",
      { x: -6.8, y: 0.43, z: 2.1 },
      Math.PI / 5,
      4.35,
      createArchitectureFallback("house", 0xfda4af, "Love House")
    );
    addBoardArchitecture(
      board,
      scene,
      "./models/buildings/building_large_2.glb",
      { x: 6.7, y: 0.43, z: 2.1 },
      -Math.PI / 5,
      5.35,
      createArchitectureFallback("hotel", 0xfbbf24, "Rose Hotel")
    );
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

    addRomanticMonopolyArchitecture(scene);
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
