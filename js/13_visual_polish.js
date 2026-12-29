(function () {
  const fireSceneName = "romanticFireplaceEffect";
  let previewState = null;
  let bypassPurchasePreview = false;

  function installCameraSwipe() {
    if (typeof Engine3D === "undefined" || !Engine3D.cam) return;
    const cameraRotation = {};
    Object.defineProperty(cameraRotation, "y", {
      enumerable: true,
      get: () => Engine3D.cam.yaw,
      set: value => { Engine3D.cam.yaw = Number(value) || 0; }
    });
    Engine3D.cam.rotation = cameraRotation;

    const screen = document.getElementById("gameScreen");
    const cameraBar = screen && screen.querySelector(".cam-bar");
    if (!screen || !cameraBar) return;
    if (!document.getElementById("centerBoardViewBtn")) {
      const centerButton = document.createElement("button");
      centerButton.type = "button";
      centerButton.className = "cam-btn";
      centerButton.id = "centerBoardViewBtn";
      centerButton.textContent = "🎯 Center View";
      centerButton.addEventListener("click", () => {
        Engine3D.cam.rotation.y = 0;
        Engine3D.cam.pitch = 0.68;
        Engine3D.cam.zoom = 1;
        Engine3D.driverCam = false;
      });
      cameraBar.appendChild(centerButton);
    }

    screen.style.touchAction = "pan-y";
    let activePointer = null;
    let previousX = 0;
    let swipeDistance = 0;
    screen.addEventListener("pointerdown", event => {
      const target = event.target;
      if (target.closest && target.closest("button, input, select, textarea, #realistic3dCanvas, .cam-bar")) return;
      activePointer = event.pointerId;
      previousX = event.clientX;
      swipeDistance = 0;
    });
    screen.addEventListener("pointermove", event => {
      if (event.pointerId !== activePointer || !game.mode || !Engine3D.scene) return;
      const deltaX = event.clientX - previousX;
      previousX = event.clientX;
      swipeDistance += Math.abs(deltaX);
      if (swipeDistance < 3) return;
      Engine3D.cam.rotation.y += deltaX * 0.008;
      if (event.cancelable) event.preventDefault();
    }, { passive: false });
    const endSwipe = event => {
      if (event.pointerId !== activePointer) return;
      activePointer = null;
    };
    screen.addEventListener("pointerup", endSwipe);
    screen.addEventListener("pointercancel", endSwipe);
  }

  function createRadialTexture(innerColor, outerColor) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    const gradient = context.createRadialGradient(64, 190, 5, 64, 145, 118);
    gradient.addColorStop(0, innerColor);
    gradient.addColorStop(0.38, innerColor);
    gradient.addColorStop(0.76, outerColor);
    gradient.addColorStop(1, "rgba(255,80,10,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return new THREE.CanvasTexture(canvas);
  }

  function installFireplace(home) {
    if (!home || !home.scene || home.scene.getObjectByName(fireSceneName)) return;
    const scene = home.scene;
    const group = new THREE.Group();
    group.name = fireSceneName;
    group.position.set(2.15, 0, -1.65);
    scene.add(group);

    const amberMap = createRadialTexture("rgba(255,246,170,0.96)", "rgba(255,67,8,0.12)");
    const goldMap = createRadialTexture("rgba(255,207,96,0.9)", "rgba(255,80,15,0.08)");
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: amberMap,
      color: 0xff7433,
      transparent: true,
      opacity: 0.64,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    }));
    glow.position.set(0, 0.86, 0);
    glow.scale.set(2.6, 2.2, 1);
    group.add(glow);

    const flames = [];
    for (let index = 0; index < 5; index++) {
      const material = new THREE.SpriteMaterial({
        map: index % 2 ? goldMap : amberMap,
        color: index % 2 ? 0xffb52e : 0xff6424,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.set((index - 2) * 0.2, 0.62 + (index % 2) * 0.08, 0.02);
      sprite.scale.set(0.58 + (index % 3) * 0.08, 1.22 + (index % 2) * 0.16, 1);
      group.add(sprite);
      flames.push({ sprite, phase: index * 1.13, baseX: sprite.position.x, baseY: sprite.position.y });
    }

    const embers = [];
    for (let index = 0; index < 18; index++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: goldMap,
        color: index % 3 === 0 ? 0xffed9a : 0xff8a30,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      }));
      const phase = (index / 18 + Math.random()) % 1;
      sprite.position.set((Math.random() - 0.5) * 0.7, 0.38 + phase * 1.7, (Math.random() - 0.5) * 0.12);
      sprite.scale.setScalar(0.09 + Math.random() * 0.1);
      group.add(sprite);
      embers.push({ sprite, phase, speed: 0.14 + Math.random() * 0.19, offset: Math.random() * Math.PI * 2 });
    }

    const fireLight = new THREE.PointLight(0xff783d, 2.8, 8, 2);
    fireLight.position.set(0, 0.85, 0.2);
    group.add(fireLight);

    let previousTime = 0;
    const animate = time => {
      if (home.scene !== scene || !group.parent) return;
      const seconds = time * 0.001;
      flames.forEach(flame => {
        const flicker = Math.sin(seconds * 7 + flame.phase);
        flame.sprite.position.x = flame.baseX + Math.sin(seconds * 3.8 + flame.phase) * 0.055;
        flame.sprite.position.y = flame.baseY + flicker * 0.075;
        flame.sprite.scale.x = 0.55 + (flicker + 1) * 0.045;
        flame.sprite.scale.y = 1.16 + (Math.cos(seconds * 5 + flame.phase) + 1) * 0.1;
        flame.sprite.material.opacity = 0.68 + (flicker + 1) * 0.1;
      });
      const delta = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 0.016;
      previousTime = time;
      embers.forEach(ember => {
        ember.phase = (ember.phase + delta * ember.speed) % 1;
        ember.sprite.position.y = 0.4 + ember.phase * 1.65;
        ember.sprite.position.x = Math.sin(seconds * 2 + ember.offset) * 0.32;
        ember.sprite.material.opacity = Math.sin(ember.phase * Math.PI) * 0.86;
      });
      fireLight.intensity = 2.25 + Math.sin(seconds * 11) * 0.42 + Math.sin(seconds * 19) * 0.18;
      requestAnimationFrame(animate);
    };
    requestAnimationFrame(animate);
  }

  function installHomeFireplace() {
    const home = window.Home3D;
    if (!home || !home.setupScene || home.visualPolishSetupInstalled) return;
    home.visualPolishSetupInstalled = true;
    const originalSetupScene = home.setupScene;
    home.setupScene = function () {
      const result = originalSetupScene.apply(this, arguments);
      installFireplace(this);
      return result;
    };
    installFireplace(home);
  }

  function showPreviewFallback(canvas, item) {
    const context = canvas.getContext("2d");
    canvas.width = canvas.clientWidth || 560;
    canvas.height = canvas.clientHeight || 290;
    const draw = time => {
      if (!previewState || previewState.canvas !== canvas) return;
      const width = canvas.width;
      const height = canvas.height;
      const spin = time * 0.001;
      context.fillStyle = "#100b13";
      context.fillRect(0, 0, width, height);
      context.save();
      context.translate(width / 2, height / 2);
      context.rotate(Math.sin(spin) * 0.18);
      context.fillStyle = item.carId ? "#fb7185" : "#fbbf24";
      context.shadowColor = context.fillStyle;
      context.shadowBlur = 32;
      context.beginPath();
      context.arc(0, 0, 62, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = "#fff7fb";
      context.font = "bold 30px sans-serif";
      context.textAlign = "center";
      context.fillText(item.carId ? "🚘" : "💖", 0, 11);
      context.restore();
      previewState.frame = requestAnimationFrame(draw);
    };
    draw(0);
  }

  function addPreviewCar(T, root, item) {
    const bodyColor = item.carId ? 0xfda4af : 0x38bdf8;
    const body = new T.Mesh(
      new T.BoxGeometry(1.72, 0.5, 2.9),
      new T.MeshStandardMaterial({ color: bodyColor, metalness: 0.42, roughness: 0.26 })
    );
    body.position.y = 0.58;
    root.add(body);
    const cabin = new T.Mesh(
      new T.BoxGeometry(1.18, 0.48, 1.35),
      new T.MeshStandardMaterial({ color: 0xfce7f3, metalness: 0.3, roughness: 0.28 })
    );
    cabin.position.set(0, 1.05, -0.15);
    root.add(cabin);
    [[-0.91, 0.4, 0.88], [0.91, 0.4, 0.88], [-0.91, 0.4, -0.92], [0.91, 0.4, -0.92]].forEach(([x, y, z]) => {
      const wheel = new T.Mesh(
        new T.CylinderGeometry(0.39, 0.39, 0.22, 24),
        new T.MeshStandardMaterial({ color: 0x17131b, roughness: 0.76 })
      );
      wheel.geometry.rotateZ(Math.PI / 2);
      wheel.position.set(x, y, z);
      root.add(wheel);
    });
  }

  function addPreviewObject(T, root, item) {
    if (item.carId || item.carMod || item.perfMod || item.bajaMod || item.tacMod) {
      addPreviewCar(T, root, item);
      return;
    }
    if (item.wheelType) {
      const wheel = new T.Group();
      const rim = new T.Mesh(
        new T.CylinderGeometry(0.82, 0.82, 0.28, 40),
        new T.MeshStandardMaterial({ color: 0xd4a948, metalness: 0.88, roughness: 0.2 })
      );
      rim.rotation.z = Math.PI / 2;
      wheel.add(rim);
      const ring = new T.Mesh(
        new T.TorusGeometry(0.58, 0.075, 12, 40),
        new T.MeshStandardMaterial({ color: 0xffe6a3, metalness: 0.84, roughness: 0.2 })
      );
      ring.rotation.y = Math.PI / 2;
      wheel.add(ring);
      root.add(wheel);
      return;
    }
    if (item.boardMod) {
      const token = new T.Mesh(
        new T.OctahedronGeometry(0.9, 1),
        new T.MeshStandardMaterial({ color: 0xfb7185, metalness: 0.6, roughness: 0.22, emissive: 0x5b1736 })
      );
      token.position.y = 0.5;
      root.add(token);
      return;
    }
    const shape = new T.Shape();
    shape.moveTo(0, 0.05);
    shape.bezierCurveTo(-0.2, 0.72, -1.02, 0.55, 0, -0.76);
    shape.bezierCurveTo(1.02, 0.55, 0.2, 0.72, 0, 0.05);
    const heart = new T.Mesh(
      new T.ExtrudeGeometry(shape, { depth: 0.24, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.08, bevelThickness: 0.08 }),
      new T.MeshStandardMaterial({ color: 0xf472b6, metalness: 0.38, roughness: 0.2, emissive: 0x451126 })
    );
    heart.position.y = 0.45;
    root.add(heart);
  }

  function buildPreview3D(state, item) {
    if (previewState !== state || !window.THREE_READY || !window.THREE) return;
    const T = window.THREE;
    const canvas = state.canvas;
    const width = canvas.clientWidth || 560;
    const height = canvas.clientHeight || 290;
    const scene = new T.Scene();
    scene.background = new T.Color(0x100b13);
    const camera = new T.PerspectiveCamera(38, width / height, 0.1, 50);
    camera.position.set(3.6, 2.6, 4.5);
    camera.lookAt(0, 0.45, 0);
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    scene.add(new T.HemisphereLight(0xffe4f0, 0x251323, 1.5));
    const keyLight = new T.DirectionalLight(0xfff0d7, 1.8);
    keyLight.position.set(3, 6, 4);
    scene.add(keyLight);
    const rimLight = new T.PointLight(0xfb7185, 2.4, 8);
    rimLight.position.set(-3, 2.4, -2);
    scene.add(rimLight);
    const platform = new T.Mesh(
      new T.CylinderGeometry(1.9, 2.05, 0.14, 48),
      new T.MeshStandardMaterial({ color: 0x382037, metalness: 0.62, roughness: 0.24 })
    );
    platform.position.y = 0.05;
    scene.add(platform);
    const product = new T.Group();
    addPreviewObject(T, product, item);
    scene.add(product);

    state.scene = scene;
    state.renderer = renderer;
    state.product = product;
    if ((item.previewGlb || (item.carId && ASSET_MANIFEST[item.carId]?.glb)) && typeof getGLTFLoader === "function") {
      const spec = ASSET_MANIFEST[item.carId];
      const loader = getGLTFLoader();
      if (loader) {
        loader.load("./" + (item.previewGlb || spec.glb), gltf => {
          if (previewState !== state) return;
          while (product.children.length) {
            product.remove(product.children[0]);
          }
          const model = gltf.scene.clone();
          const bounds = new T.Box3().setFromObject(model);
          const dimensions = new T.Vector3();
          bounds.getSize(dimensions);
          model.scale.setScalar(2.8 / (Math.max(dimensions.x, dimensions.y, dimensions.z) || 1));
          const scaledBounds = new T.Box3().setFromObject(model);
          const center = new T.Vector3();
          scaledBounds.getCenter(center);
          model.position.set(-center.x, -scaledBounds.min.y + 0.14, -center.z);
          product.add(model);
        }, undefined, () => {});
      }
    }

    let dragging = false;
    let previousX = 0;
    canvas.style.touchAction = "none";
    canvas.style.cursor = "grab";
    const onPointerDown = event => {
      dragging = true;
      previousX = event.clientX;
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
    };
    const onPointerMove = event => {
      if (!dragging) return;
      product.rotation.y += (event.clientX - previousX) * 0.012;
      previousX = event.clientX;
    };
    const endDrag = event => {
      dragging = false;
      canvas.style.cursor = "grab";
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    state.removePointerListeners = () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", endDrag);
      canvas.removeEventListener("pointercancel", endDrag);
    };
    const render = () => {
      if (previewState !== state) return;
      if (!dragging) product.rotation.y += 0.004;
      renderer.render(scene, camera);
      state.frame = requestAnimationFrame(render);
    };
    render();
  }

  function disposePreviewResources(state) {
    if (state.removePointerListeners) state.removePointerListeners();
    if (state.scene) {
      state.scene.traverse(object => {
        if (object.geometry) object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.filter(Boolean).forEach(material => {
          if (material.map) material.map.dispose();
          material.dispose();
        });
      });
    }
  }

  function closePreview(confirmed) {
    if (!previewState) return;
    const state = previewState;
    previewState = null;
    if (state.frame) cancelAnimationFrame(state.frame);
    document.removeEventListener("keydown", state.onKeyDown);
    disposePreviewResources(state);
    if (state.renderer) {
      state.renderer.dispose();
      state.renderer.forceContextLoss();
    }
    if (state.modal.parentNode) state.modal.parentNode.removeChild(state.modal);
    if (confirmed) state.onConfirm();
  }

  function tryBuildPreview(state, item) {
    try {
      buildPreview3D(state, item);
    } catch (error) {
      const status = state.modal.querySelector(".visual-preview-status");
      status.textContent = "3D preview unavailable: " + (error.message || String(error)) + " Showing a visual fallback.";
      showPreviewFallback(state.canvas, item);
    }
  }

  function openStorePreview(item, onConfirm) {
    if (previewState) closePreview(false);
    const modal = document.createElement("div");
    modal.id = "visualStorePreviewModal";
    modal.style.cssText = "position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(7,4,9,.86);";
    modal.innerHTML = '<div role="dialog" aria-modal="true" aria-labelledby="visualStorePreviewTitle" style="width:min(640px,100%);background:linear-gradient(145deg,#241322,#100b13);border:1px solid #f472b6;border-radius:16px;padding:14px;box-shadow:0 20px 70px #000b;">' +
      '<div style="display:flex;justify-content:space-between;align-items:start;gap:12px;margin-bottom:8px;"><div><span class="tier-badge tier-digital">360° Store Preview</span><h2 id="visualStorePreviewTitle" style="margin:5px 0;color:#fbbf24;font-size:1.05rem;"></h2><div class="visual-store-preview-desc" style="font-size:.8rem;color:var(--muted);"></div></div><button type="button" class="btn btn-secondary visual-preview-close" aria-label="Close preview">✕</button></div>' +
      '<canvas class="visual-store-preview-canvas" style="display:block;width:100%;height:290px;border-radius:10px;border:1px solid #553047;background:#100b13;"></canvas>' +
      '<div class="visual-preview-status" role="status" style="min-height:1.2em;margin:5px 0;font-size:.73rem;color:var(--muted);">Drag to rotate the preview.</div>' +
      '<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;"><button type="button" class="btn btn-secondary visual-preview-cancel">Cancel</button><button type="button" class="btn btn-gold visual-preview-confirm"></button></div>' +
      "</div>";
    document.body.appendChild(modal);
    modal.querySelector("#visualStorePreviewTitle").textContent = item.title;
    modal.querySelector(".visual-store-preview-desc").textContent = item.desc || "Love Coins store item";
    modal.querySelector(".visual-preview-confirm").textContent = "Continue · " + getItemConfig(item).cost + " 🪙";
    const state = {
      modal,
      canvas: modal.querySelector(".visual-store-preview-canvas"),
      scene: null,
      renderer: null,
      frame: 0,
      onConfirm,
      onKeyDown: event => { if (event.key === "Escape") closePreview(false); }
    };
    previewState = state;
    modal.querySelector(".visual-preview-close").addEventListener("click", () => closePreview(false));
    modal.querySelector(".visual-preview-cancel").addEventListener("click", () => closePreview(false));
    modal.querySelector(".visual-preview-confirm").addEventListener("click", () => closePreview(true));
    modal.addEventListener("click", event => { if (event.target === modal) closePreview(false); });
    document.addEventListener("keydown", state.onKeyDown);

    if (window.THREE_READY && window.THREE) {
      tryBuildPreview(state, item);
    } else if (typeof loadDependencies === "function") {
      modal.querySelector(".visual-preview-status").textContent = "Preparing the 3D preview…";
      loadDependencies(() => {
        if (previewState !== state) return;
        if (window.THREE_READY && window.THREE) tryBuildPreview(state, item);
        else {
          modal.querySelector(".visual-preview-status").textContent = "3D preview unavailable; showing a visual fallback.";
          showPreviewFallback(state.canvas, item);
        }
      });
    } else {
      modal.querySelector(".visual-preview-status").textContent = "3D preview unavailable; showing a visual fallback.";
      showPreviewFallback(state.canvas, item);
    }
  }

  function requiresPreview(item, buyer) {
    if (!item) return false;
    if (item.carId && appData.unlockedCars.includes(item.carId)) return false;
    if (item.digital && item.digital.startsWith("theme-") && appData.unlockedThemes.includes(item.digital)) return false;
    if (item.weatherId && appData.weatherState.unlocked.includes(item.weatherId)) return false;
    if (item.decalId && appData.unlockedDecals.includes(item.decalId)) return false;
    if (item.wheelType && appData.unlockedWheels.includes(item.wheelType)) return false;
    const config = getItemConfig(item);
    return config.cost > 0 && appData.coins >= config.cost && !!buyer;
  }

  const originalPurchaseStoreItem = window.purchaseStoreItem;
  const originalGiftGarageItemToPartner = window.giftGarageItemToPartner;
  const originalSelectOrBuyVehicleSkin = window.selectOrBuyVehicleSkin;
  window.purchaseStoreItem = function (itemId) {
    if (bypassPurchasePreview) return originalPurchaseStoreItem.apply(this, arguments);
    const item = getFullCatalog().find(entry => entry.id === itemId);
    const buyer = document.getElementById("storeActiveShopper")?.value || "p1";
    if (!requiresPreview(item, buyer)) return originalPurchaseStoreItem.apply(this, arguments);
    const context = this;
    openStorePreview(item, () => originalPurchaseStoreItem.call(context, itemId));
  };

  window.giftGarageItemToPartner = function (itemId) {
    const item = getFullCatalog().find(entry => entry.id === itemId);
    const selector = document.getElementById("storeActiveShopper");
    const buyer = selector ? selector.value : "p1";
    const recipient = buyer === "p1" ? "p2" : "p1";
    if (!requiresPreview(item, recipient)) return originalGiftGarageItemToPartner.apply(this, arguments);
    const config = getItemConfig(item);
    if (appData.coins < config.cost) return alert("Need " + config.cost + " Love Coins.");
    const context = this;
    openStorePreview(item, () => {
      const previousCoins = appData.coins;
      if (selector) selector.value = recipient;
      bypassPurchasePreview = true;
      try {
        originalPurchaseStoreItem.call(context, itemId);
      } finally {
        bypassPurchasePreview = false;
        if (selector) selector.value = buyer;
      }
      renderRewardsShop();
      if (appData.coins < previousCoins) {
        const buyerName = buyer === "p1" ? appData.p1Name : appData.p2Name;
        const recipientName = recipient === "p1" ? appData.p1Name : appData.p2Name;
        pushSystemChatMessage(buyer, buyerName, "🎁 Pit-Stop Gift: Upgraded " + recipientName + "'s ride with " + item.title + "! 🏎️✨", "Co-op gifting!", "chat");
      }
    });
  };

  window.selectOrBuyVehicleSkin = function (skinId) {
    const buyer = document.getElementById("storeActiveShopper")?.value || "p1";
    const carId = appData.equippedCars?.[buyer] || "car_default";
    const variants = VEHICLE_SKINS_MAP[carId] || [];
    const skin = variants.find(entry => entry.skinId === skinId);
    if (!skin || skin.cost <= 0 || appData.unlockedSkins.includes(skinId)) {
      return originalSelectOrBuyVehicleSkin.apply(this, arguments);
    }
    if (appData.coins < skin.cost) return originalSelectOrBuyVehicleSkin.apply(this, arguments);
    const previewItem = {
      id: "skin_" + skin.skinId,
      carId,
      previewGlb: skin.glb,
      title: skin.name,
      desc: "Preview this vehicle body kit before unlocking it.",
      defaultCost: skin.cost
    };
    const context = this;
    openStorePreview(previewItem, () => originalSelectOrBuyVehicleSkin.call(context, skinId));
  };

  installCameraSwipe();
  installHomeFireplace();
})();
