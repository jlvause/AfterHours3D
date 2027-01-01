(function () {
  "use strict";

  window.appData = window.appData || {};

  const TARGET_HEIGHT = 1.65;
  const PARTNER_POSITION = { p1: { x: -0.8, z: 1.55 }, p2: { x: 0.8, z: 1.55 } };
  const DRACO_DECODER_PATH = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/";
  const DEFAULT_STYLE = { hairColor: "#6b3f2a", outfitColor: "#f43f5e", bodyScale: 1, texture: "plain" };
  const DEFAULT_STYLES = {
    p1: DEFAULT_STYLE,
    p2: Object.assign({}, DEFAULT_STYLE, { outfitColor: "#38bdf8" })
  };
  const DECOR_CATALOG = {
    wallPaint: [
      { id: "paint_ivory", name: "Warm Ivory", color: "#e9dccb", cost: 0 },
      { id: "paint_sage", name: "Soft Sage", color: "#9bb89c", cost: 0 },
      { id: "paint_blush", name: "Blush Rose", color: "#d99aab", cost: 15 },
      { id: "paint_night", name: "Midnight Plum", color: "#66516f", cost: 20 },
      { id: "paint_sky", name: "Quiet Sky", color: "#8bb6ce", cost: 20 }
    ],
    wallpaper: [
      { id: "wallpaper_stripes", name: "Rose Stripes", pattern: "stripes", color: "#e8c5ce", accent: "#ad6279", cost: 25 },
      { id: "wallpaper_floral", name: "Garden Floral", pattern: "floral", color: "#f0d8c8", accent: "#6d9a74", cost: 35 },
      { id: "wallpaper_damask", name: "Royal Damask", pattern: "damask", color: "#d9c6a5", accent: "#704557", cost: 40 },
      { id: "wallpaper_geometric", name: "Lilac Geometry", pattern: "geometric", color: "#d9c8ec", accent: "#8061a3", cost: 30 },
      { id: "wallpaper_brick", name: "Warm Brick", pattern: "brick", color: "#c98670", accent: "#78483f", cost: 30 }
    ],
    tables: [
      { id: "table_modern", name: "Modern Glass", style: "modern", cost: 30 },
      { id: "table_rustic", name: "Rustic Oak", style: "rustic", cost: 25 },
      { id: "table_marble", name: "Luxury Marble", style: "marble", cost: 45 }
    ],
    fireplaces: [
      { id: "fireplace_modern", name: "Modern Slate", style: "modern", cost: 35 },
      { id: "fireplace_rustic", name: "Rustic Hearth", style: "rustic", cost: 30 },
      { id: "fireplace_marble", name: "Marble Mantel", style: "marble", cost: 50 }
    ]
  };
  const Home3D = {
    scene: null,
    camera: null,
    renderer: null,
    avatarMeshes: { p1: null, p2: null },
    loadedPaths: { p1: "", p2: "" },
    loadTokens: { p1: 0, p2: 0 },
    models: [],
    activeRoom: "living",
    house: null,
    controls: null,
    raycaster: null,
    pointer: null,
    interactionBound: false,
    decorMode: false,
    decorCategory: "wallPaint",
    selectedDecorTarget: null,
    selectedDecorItemId: null,
    hoveredDecorTarget: null,
    movement: null,
    houseSlots: {},
    wallMeshes: {},
    garageRoom: null,
    garageCarGroups: { p1: null, p2: null },
    garageCarSignatures: { p1: "", p2: "" },
    garageCarLoadTokens: { p1: 0, p2: 0 },
    decorPreview: null,
    houseState: null,
    loader: null,
    statusElement: null,
    initialized: false,
    initPromise: null,
    studio: { renderer: null, scene: null, camera: null, controls: null, model: null, frame: 0, token: 0, partner: "p1", flow: "single", draft: null, textures: {}, statusTimer: null },
    remoteStatus: { p1: null, p2: null },

    setStatus(message, isError) {
      if (!this.statusElement) return;
      this.statusElement.textContent = message;
      this.statusElement.style.color = isError ? "#fda4af" : "var(--muted)";
    },

    async loadScript(src) {
      return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.onload = resolve;
        script.onerror = () => reject(new Error("Could not load " + src));
        document.head.appendChild(script);
      });
    },

    async ensureThreeAndLoaders() {
      if (!window.THREE) {
        try {
          await this.loadScript("./three.min.js");
        } catch (localError) {
          await this.loadScript("https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js");
        }
      }
      if (!window.THREE) throw new Error("Three.js could not be loaded.");
      if (!window.THREE.GLTFLoader) {
        try {
          await this.loadScript("./GLTFLoader.js");
        } catch (localError) {
          try {
            await this.loadScript("https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js");
          } catch (remoteError) {
            this.setStatus("GLTFLoader is unavailable; the house will use starter avatars.", true);
          }
        }
      }
      if (!window.THREE.DRACOLoader) {
        try {
          await this.loadScript("./DRACOLoader.js");
        } catch (localError) {
          try {
            await this.loadScript("https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/DRACOLoader.js");
          } catch (remoteError) {
            this.setStatus("DRACOLoader is unavailable; compressed avatar models may not load.", true);
          }
        }
      }
      if (!window.THREE.OrbitControls) {
        try {
          await this.loadScript("./OrbitControls.js");
        } catch (localError) {
          try {
            await this.loadScript("https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js");
          } catch (remoteError) {
            this.setStatus("OrbitControls could not load; the character preview will use basic drag controls.", true);
          }
        }
      }

      if (window.THREE.GLTFLoader) {
        this.loader = new THREE.GLTFLoader();
        if (window.THREE.DRACOLoader) {
          const dracoLoader = new THREE.DRACOLoader();
          dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
          this.loader.setDRACOLoader(dracoLoader);
        }
      } else {
        this.loader = null;
        this.setStatus("House loaded with starter avatars; GLTF loaders are unavailable.", true);
      }
    },

    async loadModelMap() {
      const response = await fetch("./asset_map.json");
      if (!response.ok) throw new Error("Asset map request failed (HTTP " + response.status + ").");
      const assetMap = await response.json();
      const toCatalogModels = (category, entries) => Object.entries(entries && typeof entries === "object" ? entries : {}).map(([id, value]) => {
        if (typeof value !== "string" || !/\.glb$/i.test(value)) return null;
        let path = value.replace(/^\.?\//, "").replace(/\\/g, "/");
        if (category === "avatars") path = path.replace(/^models\/avatars\//i, "models/avatar/");
        return {
          id,
          name: id.replace(/[_-]+/g, " ").replace(/\b\w/g, character => character.toUpperCase()),
          file: path.split("/").pop(),
          path,
          category
        };
      }).filter(Boolean);
      this.models = [
        ...toCatalogModels("avatars", assetMap.avatars),
        ...toCatalogModels("accessories", assetMap.accessories)
      ].filter(model => this.isSafeCharacterCatalogModel(model));
      if (!this.models.length) throw new Error("No GLB models were found in the avatars or accessories categories.");
      this.populateModelSelects();
    },

    isSafeCharacterCatalogModel(model) {
      if (!model || typeof model.path !== "string") return false;
      if (!/^models\//i.test(model.path) || !/\.glb$/i.test(model.path)) return false;
      if (!["avatars", "accessories"].includes(String(model.category || "").toLowerCase())) return false;
      const searchable = [model.id, model.name, model.file, model.path]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .replace(/[_/.-]+/g, " ");
      return !/\b(?:boardprops?|walls?|wallpapers?|floors?|flooring|ceilings?|roofs?|doors?|doorframes?|windows?|rooms?|house|houses|mansion|building|buildings|architecture|interiorwall|exterior|stair|stairs|staircase|column|columns|balcony|balconies|cornice|trim|brick|overhang|foundation|foundations|archway)\b/.test(searchable);
    },

    getCharacterState() {
      if (!appData.characterStudio || typeof appData.characterStudio !== "object") {
        appData.characterStudio = {};
      }
      const models = this.getSelectableCharacterModels();
      const findModel = pattern => models.find(model => pattern.test(model.path));
      const state = appData.characterStudio;
      state.p1 = state.p1 && typeof state.p1 === "object" ? state.p1 : {};
      state.p2 = state.p2 && typeof state.p2 === "object" ? state.p2 : {};
      if (!models.length) {
        ["p1", "p2"].forEach(slot => {
          state[slot].style = Object.assign({}, DEFAULT_STYLES[slot], state[slot].style || {});
        });
        return state;
      }
      const defaultP1 = findModel(/quaternius_cc0_female_character_809\.glb$/i) || models[0];
      const defaultP2 = findModel(/quaternius_cc0_male_character_810\.glb$/i) || models[1] || models[0];
      if (!state.p1.model || !models.some(model => model.path === state.p1.model)) state.p1.model = defaultP1.path;
      if (!state.p2.model || !models.some(model => model.path === state.p2.model)) state.p2.model = defaultP2.path;
      ["p1", "p2"].forEach(slot => {
        state[slot].style = Object.assign({}, DEFAULT_STYLES[slot], state[slot].style || {});
      });
      return state;
    },

    updateHeaderStatus() {
      const label = document.getElementById("characterStudioEditingPartner");
      const otherStatus = document.getElementById("characterStudioOtherStatus");
      if (!label || !otherStatus) return;
      const slot = this.studio.partner;
      const other = slot === "p1" ? "p2" : "p1";
      const partnerName = slot === "p1" ? appData.p1Name : appData.p2Name;
      const otherName = other === "p1" ? appData.p1Name : appData.p2Name;
      const partnerLabel = slot === "p1" ? "Partner 1" : "Partner 2";
      label.textContent = "Editing " + partnerLabel + (partnerName && partnerName !== partnerLabel ? ": " + partnerName : "");
      const status = this.remoteStatus[other];
      const isFresh = status && Date.now() - status.updatedAt < 60000;
      const saved = this.getCharacterState()[other].ready;
      const statusText = isFresh && status.status === "customizing" ? "customizing now" :
        (saved || (isFresh && status.status === "ready") ? "ready" : "not set up yet");
      otherStatus.textContent = (otherName || (other === "p1" ? "Partner 1" : "Partner 2")) + ": " + statusText;
    },

    setAvatarStatus(slot, status, shouldSend) {
      this.remoteStatus[slot] = { status, updatedAt: Date.now() };
      if (shouldSend && typeof sendNetPacket === "function") {
        sendNetPacket({ type: "AVATAR_STATUS", slot, status, updatedAt: Date.now() });
      }
      this.updateHeaderStatus();
    },

    startStatusHeartbeat(slot) {
      if (this.studio.statusTimer) clearInterval(this.studio.statusTimer);
      this.studio.statusTimer = setInterval(() => {
        if (document.getElementById("characterStudioModal").classList.contains("open") && this.studio.partner === slot) {
          this.setAvatarStatus(slot, "customizing", true);
        }
      }, 15000);
    },

    stopStatusHeartbeat() {
      if (!this.studio.statusTimer) return;
      clearInterval(this.studio.statusTimer);
      this.studio.statusTimer = null;
    },

    receiveAvatarStatus(slot, status, updatedAt) {
      if (slot !== "p1" && slot !== "p2") return;
      if (!["customizing", "ready", "idle"].includes(status)) return;
      this.remoteStatus[slot] = { status, updatedAt: Number(updatedAt) || Date.now() };
      this.updateHeaderStatus();
    },

    beginSetup(mode) {
      const slots = mode === "both" ? ["p1", "p2"] : [mode === "p2" ? "p2" : "p1"];
      const lockedSlot = slots.find(slot => {
        const status = this.remoteStatus[slot];
        return status && status.status === "customizing" && Date.now() - status.updatedAt < 60000;
      });
      if (lockedSlot) {
        const partner = lockedSlot === "p1" ? "Partner 1" : "Partner 2";
        document.getElementById("characterStudioSelectionStatus").textContent =
          partner + " is customizing on the other phone. Try again when they finish.";
        return;
      }
      this.studio.flow = mode === "both" ? "both" : "single";
      this.activateEditor(mode === "p2" ? "p2" : "p1");
      document.getElementById("characterStudioSelection").classList.remove("open");
      document.getElementById("characterStudioModal").classList.add("open");
      this.syncModalFields();
      this.setAvatarStatus(this.studio.partner, "customizing", true);
      this.startStatusHeartbeat(this.studio.partner);
      if (this.initialized) this.openStudioPreview();
      else this.init().then(() => {
        if (document.getElementById("characterStudioModal").classList.contains("open")) this.openStudioPreview();
      });
    },

    activateEditor(slot) {
      this.studio.partner = slot;
      const previewPartner = document.getElementById("characterStudioPreviewPartner");
      if (previewPartner) previewPartner.value = slot;
      document.querySelectorAll("#characterStudioFields [data-avatar-slot]").forEach(field => {
        field.hidden = field.dataset.avatarSlot !== slot;
      });
      if (previewPartner) previewPartner.disabled = true;
      this.updateHeaderStatus();
      if (this.studio.scene) {
        this.setStudioPartner(slot);
        this.syncModalFields();
      }
    },

    closeEditor() {
      const slot = this.studio.partner;
      const state = this.getCharacterState()[slot];
      this.stopStatusHeartbeat();
      this.setAvatarStatus(slot, state.ready ? "ready" : "idle", true);
      document.getElementById("characterStudioModal").classList.remove("open");
      this.closeStudioPreview();
    },

    getSelectableCharacterModels() {
      return this.models.filter(model => this.isSafeCharacterCatalogModel(model));
    },

    populateModelSelects() {
      const modelsByCategory = new Map();
      this.getSelectableCharacterModels().forEach(model => {
        const category = String(model.category || "models").replace(/^models\/?/, "") || "models";
        if (!modelsByCategory.has(category)) modelsByCategory.set(category, []);
        modelsByCategory.get(category).push(model);
      });
      const options = Array.from(modelsByCategory.entries()).map(([category, models]) =>
        '<optgroup label="' + this.escapeHtml(category) + '">' +
        models.map(model => '<option value="' + this.escapeHtml(model.path) + '">' +
          this.escapeHtml(model.name || model.file || model.path) + '</option>').join("") +
        '</optgroup>'
      ).join("");
      ["characterStudioP1Model", "characterStudioP2Model"].forEach(id => {
        const select = document.getElementById(id);
        if (select) select.innerHTML = options;
      });
      this.syncModalFields();
    },

    escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      }[character]));
    },

    syncModalFields() {
      if (!this.models.length) return;
      const state = this.getCharacterState();
      const p1Name = document.getElementById("characterStudioP1Name");
      const p2Name = document.getElementById("characterStudioP2Name");
      const p1Model = document.getElementById("characterStudioP1Model");
      const p2Model = document.getElementById("characterStudioP2Model");
      if (p1Name) p1Name.value = appData.p1Name || "Partner 1";
      if (p2Name) p2Name.value = appData.p2Name || "Partner 2";
      if (p1Model) p1Model.value = state.p1.model;
      if (p2Model) p2Model.value = state.p2.model;
    },

    getStudioDraft() {
      const state = this.getCharacterState();
      return {
        p1: Object.assign({}, DEFAULT_STYLE, state.p1.style || {}),
        p2: Object.assign({}, DEFAULT_STYLE, state.p2.style || {})
      };
    },

    openStudioPreview() {
      const canvas = document.getElementById("characterStudioPreview");
      if (!canvas || !this.loader) return;
      this.closeStudioPreview();
      const studio = this.studio;
      studio.draft = this.getStudioDraft();
      studio.partner = this.studio.partner;
      studio.scene = new THREE.Scene();
      studio.scene.background = new THREE.Color(0x17101b);
      studio.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
      studio.camera.position.set(0, 0.92, 3.35);
      if (THREE.OrbitControls) {
        studio.controls = new THREE.OrbitControls(studio.camera, canvas);
        studio.controls.target.set(0, 0.83, 0);
        studio.controls.enablePan = false;
        studio.controls.enableDamping = true;
        studio.controls.dampingFactor = 0.08;
        studio.controls.minPolarAngle = Math.PI / 2 - 0.12;
        studio.controls.maxPolarAngle = Math.PI / 2 + 0.12;
        studio.controls.minDistance = 3.05;
        studio.controls.maxDistance = 3.7;
        studio.controls.update();
      } else {
        studio.controls = this.createFallbackStudioControls(canvas);
      }

      studio.scene.add(new THREE.HemisphereLight(0xffe6f0, 0x332139, 2.0));
      const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
      key.position.set(-2.5, 3.5, 3);
      studio.scene.add(key);
      const fill = new THREE.DirectionalLight(0xc4b5fd, 1.15);
      fill.position.set(2.5, 2, -2);
      studio.scene.add(fill);
      const rim = new THREE.DirectionalLight(0xf472b6, 1.4);
      rim.position.set(0, 2.8, -3);
      studio.scene.add(rim);
      const floor = new THREE.Mesh(
        new THREE.CircleGeometry(1.05, 48),
        new THREE.MeshStandardMaterial({ color: 0x35243a, roughness: 0.78 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.025;
      studio.scene.add(floor);
      try {
        studio.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
      } catch (error) {
        if (studio.controls) studio.controls.dispose();
        studio.controls = null;
        this.setStatus("The 3D preview could not start: " + (error.message || String(error)), true);
        return;
      }
      studio.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.resizeStudioPreview();
      studio.resizeHandler = () => this.resizeStudioPreview();
      window.addEventListener("resize", studio.resizeHandler);
      this.loadStudioAvatar();
      this.updateStudioSwatchState();
      const render = () => {
        if (!studio.renderer) return;
        studio.controls.update();
        studio.renderer.render(studio.scene, studio.camera);
        studio.frame = requestAnimationFrame(render);
      };
      render();
    },

    createFallbackStudioControls(canvas) {
      const studio = this.studio;
      let pointerX = null;
      const onPointerDown = event => {
        pointerX = event.clientX;
        canvas.setPointerCapture(event.pointerId);
      };
      const onPointerMove = event => {
        if (pointerX === null) return;
        const delta = event.clientX - pointerX;
        pointerX = event.clientX;
        studio.camera.position.x += delta * 0.006;
        const radius = Math.hypot(studio.camera.position.x, studio.camera.position.z);
        const angle = Math.atan2(studio.camera.position.x, studio.camera.position.z);
        studio.camera.position.x = Math.sin(angle) * radius;
        studio.camera.position.z = Math.cos(angle) * radius;
        studio.camera.lookAt(0, 0.83, 0);
      };
      const onPointerUp = () => { pointerX = null; };
      const onWheel = event => {
        event.preventDefault();
        const distance = Math.max(3.05, Math.min(3.7, studio.camera.position.length() + Math.sign(event.deltaY) * 0.12));
        studio.camera.position.setLength(distance);
        studio.camera.lookAt(0, 0.83, 0);
      };
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", onPointerUp);
      canvas.addEventListener("wheel", onWheel, { passive: false });
      return {
        update() {},
        dispose() {
          canvas.removeEventListener("pointerdown", onPointerDown);
          canvas.removeEventListener("pointermove", onPointerMove);
          canvas.removeEventListener("pointerup", onPointerUp);
          canvas.removeEventListener("pointercancel", onPointerUp);
          canvas.removeEventListener("wheel", onWheel);
        }
      };
    },

    closeStudioPreview() {
      const studio = this.studio;
      studio.token++;
      if (studio.frame) cancelAnimationFrame(studio.frame);
      if (studio.resizeHandler) window.removeEventListener("resize", studio.resizeHandler);
      if (studio.controls) studio.controls.dispose();
      if (studio.model) {
        studio.scene.remove(studio.model);
        this.disposeModel(studio.model);
      }
      if (studio.renderer) {
        studio.renderer.dispose();
      }
      Object.assign(studio, { renderer: null, scene: null, camera: null, controls: null, model: null, frame: 0, resizeHandler: null });
    },

    resizeStudioPreview() {
      const studio = this.studio;
      const canvas = document.getElementById("characterStudioPreview");
      if (!studio.renderer || !studio.camera || !canvas) return;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      studio.renderer.setSize(width, height, false);
      studio.camera.aspect = width / height;
      studio.camera.updateProjectionMatrix();
    },

    clearStudioModel() {
      const studio = this.studio;
      if (!studio.model) return;
      studio.scene.remove(studio.model);
      this.disposeModel(studio.model);
      studio.model = null;
    },

    loadStudioAvatar() {
      const studio = this.studio;
      if (!studio.scene || !studio.draft) return;
      const slot = studio.partner;
      const state = this.getCharacterState();
      const select = document.getElementById(slot === "p1" ? "characterStudioP1Model" : "characterStudioP2Model");
      const path = select ? select.value : state[slot].model;
      const token = ++studio.token;
      this.clearStudioModel();
      if (!this.loader || !this.getSelectableCharacterModels().some(model => model.path === path)) {
        studio.model = this.createFallbackStudioAvatar(slot);
        studio.scene.add(studio.model);
        this.applyStudioStyle();
        this.setStatus("Preview ready with a clean procedural character fallback.", false);
        return;
      }
      this.loader.load("./" + path, gltf => {
        const model = gltf.scene;
        if (token !== studio.token || !studio.scene) {
          this.disposeModel(model);
          return;
        }
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        bounds.getSize(size);
        if (!Number.isFinite(size.y) || size.y <= 0) {
          this.disposeModel(model);
          this.setStatus("The selected model has no measurable height.", true);
          return;
        }
        model.scale.multiplyScalar(TARGET_HEIGHT / size.y);
        model.updateMatrixWorld(true);
        const normalizedBounds = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        normalizedBounds.getCenter(center);
        model.position.set(-center.x, -normalizedBounds.min.y, -center.z);
        model.userData.studioBaseScaleX = model.scale.x;
        this.prepareStudioMaterials(model);
        studio.model = model;
        studio.scene.add(model);
        this.applyStudioStyle();
        this.setStatus("Preview ready. Drag to rotate; scroll for a slight zoom.", false);
      }, undefined, error => {
        if (token !== studio.token) return;
        studio.model = this.createFallbackStudioAvatar(slot);
        studio.scene.add(studio.model);
        this.applyStudioStyle();
        this.setStatus("That GLB is not available yet; using a clean procedural character fallback.", false);
      });
    },

    prepareStudioMaterials(model) {
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      const height = Math.max(bounds.max.y - bounds.min.y, 0.001);
      model.traverse(mesh => {
        if (!mesh.isMesh) return;
        const hasMultipleMaterials = Array.isArray(mesh.material);
        const source = hasMultipleMaterials ? mesh.material : [mesh.material];
        const meshName = String(mesh.name || "").toLowerCase();
        const box = new THREE.Box3().setFromObject(mesh);
        const relativeY = ((box.min.y + box.max.y) / 2 - bounds.min.y) / height;
        const styledMaterials = source.filter(Boolean).map(material => {
          const clone = material.clone();
          clone.userData.studioBaseColor = material.color ? material.color.clone() : new THREE.Color("#ffffff");
          clone.userData.studioBaseMap = material.map || null;
          const names = (meshName + " " + String(material.name || "").toLowerCase()).toLowerCase();
          clone.userData.studioGroup = /hair|brow|beard|mustache|ponytail/.test(names) ? "hair" :
            /cloth|shirt|pant|dress|coat|skirt|shoe|boot|armor|outfit|sleeve|sock/.test(names) ? "outfit" :
            relativeY > 0.95 ? "hair" : relativeY > 0.18 && relativeY < 0.82 ? "outfit" : "body";
          return clone;
        });
        mesh.material = hasMultipleMaterials ? styledMaterials : styledMaterials[0] || source[0];
      });
    },

    getStudioTexture(pattern) {
      const studio = this.studio;
      if (studio.textures[pattern]) return studio.textures[pattern];
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      const context = canvas.getContext("2d");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, 128, 128);
      if (pattern === "weave") {
        context.strokeStyle = "#777777";
        context.lineWidth = 3;
        for (let offset = -128; offset < 256; offset += 16) {
          context.beginPath(); context.moveTo(offset, 0); context.lineTo(offset + 128, 128); context.stroke();
          context.beginPath(); context.moveTo(offset + 128, 0); context.lineTo(offset, 128); context.stroke();
        }
      } else if (pattern === "dots") {
        context.fillStyle = "#777777";
        for (let y = 12; y < 128; y += 24) for (let x = 12; x < 128; x += 24) {
          context.beginPath(); context.arc(x, y, 4, 0, Math.PI * 2); context.fill();
        }
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(3, 3);
      studio.textures[pattern] = texture;
      return texture;
    },

    applyStyleToModel(model, style) {
      model.traverse(mesh => {
        if (!mesh.isMesh) return;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach(material => {
          if (!material || !material.userData.studioGroup) return;
          const group = material.userData.studioGroup;
          if (group === "hair") material.color.set(style.hairColor);
          else if (group === "outfit") material.color.set(style.outfitColor);
          else material.color.copy(material.userData.studioBaseColor);
          if (group === "outfit" && style.texture !== "plain") {
            material.map = this.getStudioTexture(style.texture);
            material.color.set(style.outfitColor);
          } else material.map = material.userData.studioBaseMap;
          material.needsUpdate = true;
        });
      });
      model.scale.x = (model.userData.studioBaseScaleX || model.scale.y) * (Number(style.bodyScale) || 1);
    },

    applyStudioStyle(override) {
      const studio = this.studio;
      if (!studio.model || !studio.draft) return;
      const style = Object.assign({}, studio.draft[studio.partner], override || {});
      this.applyStyleToModel(studio.model, style);
    },

    updateStudioSwatchState() {
      const studio = this.studio;
      if (!studio.draft) return;
      const style = studio.draft[studio.partner];
      document.querySelectorAll("#characterStudioModal [data-style-group]").forEach(button => {
        const group = button.dataset.styleGroup;
        const selected = style[group] === button.dataset.styleValue;
        button.classList.toggle("selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      const range = document.getElementById("characterStudioBodyScale");
      if (range) range.value = style.bodyScale;
    },

    setStudioOption(group, value, commit) {
      const studio = this.studio;
      if (!studio.draft) return;
      if (commit) studio.draft[studio.partner][group] = value;
      this.applyStudioStyle({ [group]: value });
      if (commit) this.updateStudioSwatchState();
    },

    setStudioPartner(slot) {
      if (slot !== this.studio.partner) return;
      this.loadStudioAvatar();
      this.updateStudioSwatchState();
    },

    setupScene() {
      const canvas = document.getElementById("home3DCanvas");
      if (!canvas) throw new Error("The home hub canvas was not found.");
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
      this.renderer.setClearColor(0x160b18);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0x160b18);
      this.scene.fog = new THREE.Fog(0x160b18, 12, 32);
      this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / Math.max(window.innerHeight, 1), 0.1, 100);
      this.camera.position.set(0, 4.2, 10.8);
      this.camera.lookAt(0, 1.25, -0.3);
      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2();
      if (THREE.OrbitControls) {
        this.controls = new THREE.OrbitControls(this.camera, canvas);
        this.controls.target.set(0, 1.25, -0.3);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.08;
        this.controls.minDistance = 6;
        this.controls.maxDistance = 24;
        this.controls.maxPolarAngle = Math.PI * 0.49;
        this.controls.update();
      } else this.controls = this.createHouseControls(canvas);

      this.scene.add(new THREE.HemisphereLight(0xffe6f0, 0x261525, 0.9));
      const keyLight = new THREE.DirectionalLight(0xfff1d0, 1.1);
      keyLight.position.set(-3, 7, 5);
      this.scene.add(keyLight);
      const fillLight = new THREE.DirectionalLight(0xc4b5fd, 0.5);
      fillLight.position.set(4, 4, -3);
      this.scene.add(fillLight);

      this.createHouseEnvironment();
      this.bindHouseInteractions(canvas);
      ["p1", "p2"].forEach(slot => {
        this.avatarMeshes[slot] = this.createFallbackAvatar(slot);
        this.scene.add(this.avatarMeshes[slot]);
      });
      this.syncHouseState(false);
      const activeFloor = this.getHouseState().players[this.getHouseState().activePartner].floor;
      this.focusRoom(activeFloor === "upstairs" ? "upstairs" : "living",
        document.getElementById(activeFloor === "upstairs" ? "camLoftBtn" : "camLivingBtn"));

      this.initialized = true;
      this.resize();
      this.renderLoop();
      window.addEventListener("resize", () => this.resize());
    },

    createHouseControls(canvas) {
      const target = new THREE.Vector3(0, 1.25, -0.3);
      const offset = this.camera.position.clone().sub(target);
      let radius = offset.length();
      let yaw = Math.atan2(offset.x, offset.z);
      let pitch = Math.acos(Math.max(-1, Math.min(1, offset.y / radius)));
      let pointer = null;
      const updateCamera = () => {
        this.camera.position.set(
          target.x + radius * Math.sin(pitch) * Math.sin(yaw),
          target.y + radius * Math.cos(pitch),
          target.z + radius * Math.sin(pitch) * Math.cos(yaw)
        );
        this.camera.lookAt(target);
      };
      const onDown = event => {
        pointer = { x: event.clientX, y: event.clientY };
        canvas.setPointerCapture(event.pointerId);
      };
      const onMove = event => {
        if (!pointer) return;
        yaw -= (event.clientX - pointer.x) * 0.008;
        pitch = Math.max(0.18, Math.min(1.48, pitch + (event.clientY - pointer.y) * 0.006));
        pointer = { x: event.clientX, y: event.clientY };
        updateCamera();
      };
      const onUp = () => { pointer = null; };
      const onWheel = event => {
        event.preventDefault();
        radius = Math.max(6, Math.min(24, radius + Math.sign(event.deltaY) * 0.4));
        updateCamera();
      };
      const syncAngles = () => {
        const currentOffset = this.camera.position.clone().sub(target);
        radius = Math.max(currentOffset.length(), 0.001);
        yaw = Math.atan2(currentOffset.x, currentOffset.z);
        pitch = Math.acos(Math.max(-1, Math.min(1, currentOffset.y / radius)));
      };
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointercancel", onUp);
      canvas.addEventListener("wheel", onWheel, { passive: false });
      return {
        target,
        update: syncAngles,
        dispose() {
          canvas.removeEventListener("pointerdown", onDown);
          canvas.removeEventListener("pointermove", onMove);
          canvas.removeEventListener("pointerup", onUp);
          canvas.removeEventListener("pointercancel", onUp);
          canvas.removeEventListener("wheel", onWheel);
        }
      };
    },

    createHouseEnvironment() {
      const house = new THREE.Group();
      house.name = "afterHoursHouse";
      this.scene.add(house);
      this.house = house;

      const materials = {
        floor: new THREE.MeshStandardMaterial({ color: 0x684738, roughness: 0.76 }),
        wall: new THREE.MeshStandardMaterial({ color: 0xd5c0aa, roughness: 0.92, side: THREE.DoubleSide }),
        trim: new THREE.MeshStandardMaterial({ color: 0x5d352c, roughness: 0.62 }),
        rug: new THREE.MeshStandardMaterial({ color: 0x813c63, roughness: 0.95 }),
        sofa: new THREE.MeshStandardMaterial({ color: 0x7d3b56, roughness: 0.9 }),
        cushion: new THREE.MeshStandardMaterial({ color: 0xe9a8b7, roughness: 0.94 }),
        wood: new THREE.MeshStandardMaterial({ color: 0x583625, roughness: 0.58 }),
        glass: new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x16465b, roughness: 0.28 }),
        metal: new THREE.MeshStandardMaterial({ color: 0x667085, metalness: 0.72, roughness: 0.3 })
      };
      const box = (parent, material, size, position, rotation) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
        mesh.position.set(position[0], position[1], position[2]);
        if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
        parent.add(mesh);
        return mesh;
      };
      const wall = (parent, id, material, size, position, rotation) => {
        const mesh = box(parent, material.clone(), size, position, rotation);
        mesh.name = id;
        mesh.userData.wallId = id;
        mesh.userData.wallDimensions = { width: Math.max(size[0], size[2]), height: size[1] };
        this.wallMeshes[id] = mesh;
        return mesh;
      };
      const room = (centerX, floorMaterial, roomId) => {
        const group = new THREE.Group();
        group.position.x = centerX;
        house.add(group);
        box(group, floorMaterial, [10.4, 0.18, 10.4], [0, -0.09, 0]);
        wall(group, "wall_" + roomId + "_back", materials.wall, [10.4, 3.5, 0.22], [0, 1.68, -5.25]);
        wall(group, "wall_" + roomId + "_left", materials.wall, [0.22, 3.5, 10.4], [-5.25, 1.68, 0]);
        wall(group, "wall_" + roomId + "_right", materials.wall, [0.22, 3.5, 10.4], [5.25, 1.68, 0]);
        box(group, materials.trim, [10.5, 0.18, 0.24], [0, 3.42, -5.25]);
        box(group, materials.trim, [0.24, 0.18, 10.5], [-5.25, 3.42, 0]);
        box(group, materials.trim, [0.24, 0.18, 10.5], [5.25, 3.42, 0]);
        return group;
      };

      const living = room(0, materials.floor, "living");
      const bedroom = room(-12, materials.floor, "bedroom");
      const garage = room(12, new THREE.MeshStandardMaterial({ color: 0x59606b, roughness: 0.84 }), "garage");
      this.garageRoom = garage;

      box(living, materials.rug, [4.1, 0.035, 3.1], [0, 0.02, 0.7]);
      box(living, materials.sofa, [4.1, 0.82, 0.72], [0, 0.57, -3.25]);
      box(living, materials.sofa, [0.7, 1.05, 2.1], [-1.72, 0.65, -2.72]);
      box(living, materials.sofa, [0.7, 1.05, 2.1], [1.72, 0.65, -2.72]);
      box(living, materials.cushion, [1.05, 0.2, 0.65], [-0.95, 1.1, -3.02]);
      box(living, materials.cushion, [1.05, 0.2, 0.65], [0.95, 1.1, -3.02]);
      this.createFurnitureSlot("livingTable", living, [2.4, 0.64, -0.05], [2.4, 1.25, 0.16], "table");
      this.createFurnitureSlot("fireplace", living, [-3.15, 0, -4.94], [1.6, 2.4, 0.16], "fireplace");
      box(living, materials.glass, [3.2, 1.3, 0.06], [0, 2.2, -5.11]);
      [[-1.72, 2.2, -5.05], [1.72, 2.2, -5.05]].forEach(position =>
        box(living, materials.trim, [0.12, 1.55, 0.16], position));
      box(living, materials.trim, [3.5, 0.12, 0.16], [0, 2.2, -5.05]);
      box(living, materials.trim, [3.5, 0.12, 0.16], [0, 1.55, -5.05]);

      box(bedroom, materials.rug, [3.7, 0.03, 3.1], [0, 0.02, -0.6]);
      box(bedroom, materials.wood, [3.5, 0.55, 4.1], [0, 0.33, -1.25]);
      box(bedroom, materials.cushion, [3.45, 0.35, 2.4], [0, 0.76, -1.75]);
      box(bedroom, materials.sofa, [3.5, 0.55, 0.22], [0, 1.0, -3.32]);
      box(bedroom, materials.wood, [0.9, 0.7, 0.9], [-3.1, 0.35, -2.1]);
      box(bedroom, materials.wood, [0.9, 0.7, 0.9], [3.1, 0.35, -2.1]);

      const bayLineMaterial = new THREE.MeshStandardMaterial({ color: 0xe2c979, roughness: 0.72 });
      [-4.45, 0, 4.45].forEach(x => box(garage, bayLineMaterial, [0.055, 0.018, 8.2], [x, 0.01, 0]));
      [-4.1, 4.1].forEach(z => box(garage, bayLineMaterial, [8.9, 0.018, 0.055], [0, 0.01, z]));
      box(garage, materials.glass, [3.8, 1.1, 0.06], [0, 2.05, -5.11]);

      const loft = new THREE.Group();
      loft.name = "houseSecondStory";
      house.add(loft);
      box(loft, materials.floor, [6.8, 0.2, 5.8], [0, 3.42, -1.15]);
      wall(loft, "wall_loft_back", materials.wall, [6.8, 3.0, 0.22], [0, 4.98, -4.05]);
      wall(loft, "wall_loft_left", materials.wall, [0.22, 3.0, 5.8], [-3.3, 4.98, -1.15]);
      wall(loft, "wall_loft_right", materials.wall, [0.22, 3.0, 5.8], [3.3, 4.98, -1.15]);
      box(loft, materials.trim, [6.9, 0.16, 0.24], [0, 6.42, -4.05]);
      box(loft, materials.trim, [0.24, 0.16, 5.9], [-3.3, 6.42, -1.15]);
      box(loft, materials.trim, [0.24, 0.16, 5.9], [3.3, 6.42, -1.15]);
      this.createFurnitureSlot("gameTable", loft, [0, 3.42, -1.25], [2.2, 1.35, 0.2], "table");

      const stairRoot = new THREE.Group();
      stairRoot.name = "houseStairs";
      stairRoot.userData.houseAction = "stairs";
      const stairMaterial = new THREE.MeshStandardMaterial({ color: 0x76513d, roughness: 0.68 });
      for (let index = 0; index < 11; index++) {
        const t = index / 10;
        const step = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.18, 0.58), stairMaterial.clone());
        step.position.set(3.35 - t * 2.2, 0.12 + t * 3.28, 3.8 - t * 4.4);
        step.rotation.y = Math.atan2(-2.2, -4.4);
        step.name = "stair_step_" + (index + 1);
        step.userData.houseAction = "stairs";
        stairRoot.add(step);
      }
      const stairHit = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, 3.55, 5.3),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.001, depthWrite: false })
      );
      stairHit.position.set(2.25, 1.85, 1.6);
      stairHit.rotation.y = Math.atan2(-2.2, -4.4);
      stairHit.userData.houseAction = "stairs";
      stairRoot.add(stairHit);
      house.add(stairRoot);
      this.stairRoot = stairRoot;

      const petBed = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.82, 0.18, 32), materials.sofa);
      petBed.position.set(-3.55, 0.1, 2.65);
      living.add(petBed);
      const petCushion = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.12, 32), materials.cushion);
      petCushion.position.set(-3.55, 0.22, 2.65);
      living.add(petCushion);
      const bowlMaterial = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.68, roughness: 0.28 });
      const foodMaterial = new THREE.MeshStandardMaterial({ color: 0x8b5e3c, roughness: 0.88 });
      [-4.25, -3.35].forEach((x, index) => {
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.19, 0.16, 20), bowlMaterial);
        bowl.position.set(x, 0.08, 3.9);
        living.add(bowl);
        if (index === 0) {
          const food = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 16), foodMaterial);
          food.position.set(x, 0.17, 3.9);
          living.add(food);
        }
      });
      const petToy = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.48 }));
      petToy.position.set(-2.55, 0.17, 2.45);
      living.add(petToy);

      return house;
    },

    createFurnitureSlot(id, parent, position, dimensions, type) {
      const anchor = new THREE.Group();
      anchor.name = "furnitureSlot_" + id;
      anchor.position.set(position[0], position[1], position[2]);
      anchor.userData.houseAction = "furniture";
      anchor.userData.slotId = id;
      anchor.userData.slotType = type;
      if (id === "gameTable") anchor.userData.gameTriggers = ["cards", "die", "games"];
      anchor.userData.anchor = { position: anchor.position.clone(), rotation: anchor.rotation.clone(), scale: anchor.scale.clone() };
      parent.add(anchor);
      this.houseSlots[id] = { anchor, dimensions, type };
      return anchor;
    },

    getHouseState() {
      if (!appData.houseState || typeof appData.houseState !== "object") appData.houseState = {};
      const state = appData.houseState;
      if (!state.players || typeof state.players !== "object") state.players = {};
      ["p1", "p2"].forEach(slot => {
        const player = state.players[slot];
        if (!player || typeof player !== "object") {
          state.players[slot] = {
            floor: "downstairs",
            x: PARTNER_POSITION[slot].x,
            y: 0,
            z: PARTNER_POSITION[slot].z
          };
        } else {
          player.floor = player.floor === "upstairs" ? "upstairs" : "downstairs";
          player.x = Number.isFinite(Number(player.x)) ? Number(player.x) : PARTNER_POSITION[slot].x;
          player.y = player.floor === "upstairs" ? 3.52 : 0;
          player.z = Number.isFinite(Number(player.z)) ? Number(player.z) : PARTNER_POSITION[slot].z;
        }
      });
      if (state.activePartner !== "p1" && state.activePartner !== "p2") state.activePartner = "p1";
      if (!appData.wallStyles || typeof appData.wallStyles !== "object") appData.wallStyles = {};
      if (!Array.isArray(appData.ownedDecor)) appData.ownedDecor = ["paint_ivory", "paint_sage", "table_starter", "fireplace_starter"];
      if (!appData.equippedFurniture || typeof appData.equippedFurniture !== "object") {
        appData.equippedFurniture = {
          livingTable: "table_starter",
          gameTable: "table_starter",
          fireplace: "fireplace_starter"
        };
      }
      return state;
    },

    syncHouseState(shouldSave) {
      if (!this.scene) return;
      this.movement = null;
      this.houseState = this.getHouseState();
      ["p1", "p2"].forEach(slot => this.applyHousePlayerPosition(slot));
      Object.entries(this.wallMeshes).forEach(([wallId, mesh]) => {
        this.applyWallStyle(mesh, appData.wallStyles[wallId]);
      });
      Object.keys(this.houseSlots).forEach(slotId => {
        const equipped = appData.equippedFurniture[slotId] || (slotId === "fireplace" ? "fireplace_starter" : "table_starter");
        this.rebuildFurnitureSlot(slotId, equipped);
      });
      this.syncGarageCars();
      const activeButton = document.getElementById("homeActivePartnerBtn");
      if (activeButton) activeButton.textContent = "🚶 " + (this.houseState.activePartner === "p1" ? appData.p1Name : appData.p2Name);
      if (shouldSave && typeof saveAppData === "function") saveAppData();
    },

    applyHousePlayerPosition(slot) {
      const player = this.getHouseState().players[slot];
      const avatar = this.avatarMeshes[slot];
      if (!avatar || !player) return;
      avatar.position.set(player.x, player.y, player.z);
    },

    createFurniturePart(anchor, material, size, position, rotation) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
      mesh.position.set(position[0], position[1], position[2]);
      if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
      mesh.userData.houseAction = "furniture";
      anchor.add(mesh);
      return mesh;
    },

    rebuildFurnitureSlot(slotId, itemId) {
      const slot = this.houseSlots[slotId];
      if (!slot) return;
      const { anchor, dimensions, type } = slot;
      while (anchor.children.length) {
        const child = anchor.children[0];
        anchor.remove(child);
        child.traverse(object => {
          if (object.geometry) object.geometry.dispose();
          const mats = Array.isArray(object.material) ? object.material : [object.material];
          mats.filter(Boolean).forEach(material => {
            if (material.map) material.map.dispose();
            material.dispose();
          });
        });
      }
      const item = (DECOR_CATALOG[type === "fireplace" ? "fireplaces" : "tables"] || []).find(entry => entry.id === itemId);
      const style = item ? item.style : "rustic";
      const wood = style === "rustic" ? 0x754a2d : (style === "marble" ? 0xddd8d0 : 0x334155);
      const topColor = style === "marble" ? 0xe7e2dc : (style === "modern" ? 0x8bc4ce : 0x9b6946);
      const frame = new THREE.MeshStandardMaterial({ color: wood, roughness: style === "marble" ? 0.28 : 0.7, metalness: style === "modern" ? 0.42 : 0.04 });
      const surface = new THREE.MeshStandardMaterial({ color: topColor, roughness: style === "marble" ? 0.24 : 0.48, metalness: style === "modern" ? 0.3 : 0.02 });
      if (type === "table") {
        const [width, depth] = dimensions;
        const legHeight = slotId === "gameTable" ? 0.75 : 0.56;
        this.createFurniturePart(anchor, surface, [width, 0.16, depth], [0, legHeight, 0]);
        const legMat = frame;
        [[-0.84, -0.5], [0.84, -0.5], [-0.84, 0.5], [0.84, 0.5]].forEach(([x, z]) => {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, legHeight, 8), legMat);
          leg.position.set(x * width / 2, legHeight / 2, z * depth / 2);
          leg.userData.houseAction = "furniture";
          anchor.add(leg);
        });
        if (style === "modern") {
          const inset = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.025, depth * 0.76), new THREE.MeshStandardMaterial({ color: 0x9ee8f5, transparent: true, opacity: 0.48, metalness: 0.45, roughness: 0.18 }));
          inset.position.set(0, legHeight + 0.095, 0);
          inset.userData.houseAction = "furniture";
          anchor.add(inset);
        } else if (style === "marble") {
          for (let vein = 0; vein < 5; vein++) {
            const line = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.009, 0.018), new THREE.MeshStandardMaterial({ color: vein % 2 ? 0x9b8799 : 0xb9aebe, roughness: 0.55 }));
            line.position.set(0, legHeight + 0.086, -depth * 0.34 + vein * depth * 0.16);
            line.rotation.y = (vein - 2) * 0.08;
            line.userData.houseAction = "furniture";
            anchor.add(line);
          }
        }
      } else {
        const [width, height] = dimensions;
        const bodyMat = new THREE.MeshStandardMaterial({ color: style === "marble" ? 0xd8c9bd : wood, roughness: style === "marble" ? 0.33 : 0.8 });
        this.createFurniturePart(anchor, bodyMat, [width, height, 0.4], [0, height / 2, 0]);
        this.createFurniturePart(anchor, frame, [width + 0.16, 0.2, 0.5], [0, height + 0.1, 0]);
        const opening = new THREE.Mesh(new THREE.BoxGeometry(width * 0.58, height * 0.48, 0.035), new THREE.MeshBasicMaterial({ color: 0x1b1115 }));
        opening.position.set(0, height * 0.47, 0.215);
        opening.userData.houseAction = "furniture";
        anchor.add(opening);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(width * 0.16, height * 0.32, 7), new THREE.MeshBasicMaterial({ color: 0xff9f43 }));
        flame.position.set(0, height * 0.45, 0.27);
        flame.rotation.x = Math.PI;
        flame.userData.houseAction = "furniture";
        anchor.add(flame);
        const fireGlow = new THREE.Mesh(
          new THREE.SphereGeometry(width * 0.1, 12, 10),
          new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.55 })
        );
        fireGlow.position.set(0, height * 0.34, 0.27);
        fireGlow.userData.houseAction = "furniture";
        anchor.add(fireGlow);
        const fireLight = new THREE.PointLight(0xff762e, 1.1, 3.2);
        fireLight.position.set(0, height * 0.36, 0.48);
        anchor.add(fireLight);
      }
      anchor.userData.slotId = slotId;
      anchor.userData.slotType = type;
      anchor.userData.houseAction = "furniture";
    },

    clearGarageCarGroup(group) {
      if (!group) return;
      group.traverse(object => {
        if (!object.isMesh) return;
        if (object.geometry) object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.filter(Boolean).forEach(material => material.dispose());
      });
    },

    addGarageCarFallback(group, slot) {
      const mods = appData.carMods && appData.carMods[slot] || {};
      const bodyColor = mods.body || (slot === "p1" ? "#fb7185" : "#38bdf8");
      const bodyMaterial = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.42, roughness: 0.28 });
      const glassMaterial = new THREE.MeshStandardMaterial({ color: 0x9bd5e8, metalness: 0.2, roughness: 0.2 });
      const tireMaterial = new THREE.MeshStandardMaterial({ color: 0x17131b, roughness: 0.76 });
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.42, 2.45), bodyMaterial);
      chassis.position.y = 0.53;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.48, 1.2), glassMaterial);
      cabin.position.set(0, 0.94, 0);
      group.add(chassis, cabin);
      [[-0.72, 0.3, 0.78], [0.72, 0.3, 0.78], [-0.72, 0.3, -0.78], [0.72, 0.3, -0.78]].forEach(([x, y, z]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.18, 20), tireMaterial);
        wheel.geometry.rotateZ(Math.PI / 2);
        wheel.position.set(x, y, z);
        group.add(wheel);
      });
    },

    syncGarageCars() {
      if (!this.garageRoom) return;
      const skinsMap = typeof VEHICLE_SKINS_MAP !== 'undefined' ? VEHICLE_SKINS_MAP : (window.VEHICLE_SKINS_MAP || {});
      const manifest = typeof ASSET_MANIFEST !== 'undefined' ? ASSET_MANIFEST : (window.ASSET_MANIFEST || {});
      ["p1", "p2"].forEach((slot, index) => {
        const carId = appData.equippedCars && appData.equippedCars[slot] || "car_default";
        const skinId = appData.equippedSkins && appData.equippedSkins[slot] && appData.equippedSkins[slot][carId] || "";
        const skin = (skinsMap[carId] || []).find(item => item.skinId === skinId);
        const mods = appData.carMods && appData.carMods[slot] || {};
        const signature = [carId, skinId, mods.body || ""].join("|");
        if (this.garageCarSignatures[slot] === signature) return;
        this.garageCarSignatures[slot] = signature;
        const loadToken = ++this.garageCarLoadTokens[slot];
        const oldGroup = this.garageCarGroups[slot];
        if (oldGroup) {
          this.garageRoom.remove(oldGroup);
          this.clearGarageCarGroup(oldGroup);
        }
        const group = new THREE.Group();
        group.name = "garageCar-" + slot;
        group.position.set(index === 0 ? -2.25 : 2.25, 0, -2.75);
        group.rotation.y = Math.PI;
        this.garageRoom.add(group);
        this.garageCarGroups[slot] = group;
        this.addGarageCarFallback(group, slot);

        const asset = manifest[carId] || manifest.car_default || {};
        const path = skin && skin.glb || asset.glb;
        const loader = this.loader || getGLTFLoader();
        if (!path || !loader) return;
        loader.load("./" + path, gltf => {
          if (this.garageCarLoadTokens[slot] !== loadToken || this.garageCarGroups[slot] !== group) return;
          const model = gltf.scene.clone();
          model.updateMatrixWorld(true);
          const originalBounds = new THREE.Box3().setFromObject(model);
          const originalSize = new THREE.Vector3();
          originalBounds.getSize(originalSize);
          if (!Number.isFinite(originalSize.x + originalSize.y + originalSize.z) || Math.max(originalSize.x, originalSize.y, originalSize.z) <= 0) return;
          model.scale.setScalar(2.75 / Math.max(originalSize.x, originalSize.y, originalSize.z));
          model.updateMatrixWorld(true);
          const bounds = new THREE.Box3().setFromObject(model);
          const center = new THREE.Vector3();
          bounds.getCenter(center);
          model.position.set(-center.x, -bounds.min.y, -center.z);
          model.traverse(object => {
            if (!object.isMesh) return;
            if (object.geometry) object.geometry = object.geometry.clone();
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            const tinted = materials.map(material => {
              const clone = material.clone();
              if (clone.color && mods.body) clone.color.set(mods.body);
              return clone;
            });
            object.material = Array.isArray(object.material) ? tinted : tinted[0];
          });
          while (group.children.length) {
            const child = group.children[0];
            group.remove(child);
            this.clearGarageCarGroup(child);
          }
          group.add(model);
        }, undefined, () => {});
      });
    },

    applyWallStyle(mesh, style) {
      if (!mesh || !mesh.material) return;
      const material = mesh.material;
      if (material.map) {
        material.map.dispose();
        material.map = null;
      }
      material.color.set(style && style.color ? style.color : "#d5c0aa");
      if (style && style.pattern) {
        const dimensions = mesh.userData.wallDimensions || { width: 1, height: 1 };
        const width = dimensions.width;
        const height = dimensions.height;
        material.map = this.createWallpaperTexture(style.pattern, style.color, style.accent, width, height);
        material.color.set("#ffffff");
      }
      material.needsUpdate = true;
    },

    createWallpaperTexture(pattern, baseColor, accentColor, width, height) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const context = canvas.getContext("2d");
      context.fillStyle = baseColor || "#e8c5ce";
      context.fillRect(0, 0, 256, 256);
      context.strokeStyle = accentColor || "#ad6279";
      context.fillStyle = accentColor || "#ad6279";
      if (pattern === "stripes") {
        for (let x = 0; x < 256; x += 32) context.fillRect(x, 0, 12, 256);
      } else if (pattern === "floral") {
        for (let y = 16; y < 256; y += 64) for (let x = 16; x < 256; x += 64) {
          for (let petal = 0; petal < 5; petal++) {
            const angle = petal * Math.PI * 2 / 5;
            context.beginPath();
            context.ellipse(x + Math.cos(angle) * 9, y + Math.sin(angle) * 9, 5, 9, angle, 0, Math.PI * 2);
            context.fill();
          }
          context.fillStyle = baseColor || "#e8c5ce";
          context.beginPath(); context.arc(x, y, 4, 0, Math.PI * 2); context.fill();
          context.fillStyle = accentColor || "#ad6279";
        }
      } else if (pattern === "damask") {
        for (let y = 32; y < 256; y += 64) for (let x = 32; x < 256; x += 64) {
          context.beginPath(); context.moveTo(x, y - 20); context.bezierCurveTo(x + 24, y - 8, x + 24, y + 8, x, y + 20); context.bezierCurveTo(x - 24, y + 8, x - 24, y - 8, x, y - 20); context.fill();
          context.beginPath(); context.arc(x, y, 5, 0, Math.PI * 2); context.fill();
        }
      } else if (pattern === "geometric") {
        for (let y = 0; y < 256; y += 48) for (let x = 0; x < 256; x += 48) {
          context.beginPath(); context.moveTo(x + 24, y + 3); context.lineTo(x + 45, y + 24); context.lineTo(x + 24, y + 45); context.lineTo(x + 3, y + 24); context.closePath(); context.stroke();
        }
      } else if (pattern === "brick") {
        context.lineWidth = 3;
        for (let y = 0; y <= 256; y += 32) {
          context.beginPath(); context.moveTo(0, y); context.lineTo(256, y); context.stroke();
        }
        for (let row = 0; row < 8; row++) for (let x = (row % 2) * 32; x <= 256; x += 64) {
          context.beginPath(); context.moveTo(x, row * 32); context.lineTo(x, (row + 1) * 32); context.stroke();
        }
      }
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(Math.max(1, width / 1.8), Math.max(1, height / 1.8));
      if ("colorSpace" in texture && THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
      else if ("encoding" in texture && THREE.sRGBEncoding) texture.encoding = THREE.sRGBEncoding;
      return texture;
    },

    bindHouseInteractions(canvas) {
      if (this.interactionBound) return;
      this.interactionBound = true;
      let pointerStart = null;
      canvas.addEventListener("pointerdown", event => {
        pointerStart = { x: event.clientX, y: event.clientY, moved: false };
      });
      canvas.addEventListener("pointermove", event => {
        if (pointerStart && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 8) pointerStart.moved = true;
        if (!this.decorMode || (pointerStart && pointerStart.moved)) return;
        const hit = this.raycastHouse(event);
        const target = hit && this.getHouseActionTarget(hit.object);
        this.setDecorHighlight(target && (target.wallId || target.slotId) ? hit.object : null);
      });
      const onPointerUp = event => {
        if (!pointerStart) return;
        const wasTap = !pointerStart.moved && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) <= 8;
        pointerStart = null;
        if (!wasTap || this.hasBlockingModal()) return;
        const hit = this.raycastHouse(event);
        if (!hit) {
          if (this.decorMode) this.setDecorHighlight(null);
          return;
        }
        const action = this.getHouseActionTarget(hit.object);
        if (!action) return;
        if (this.decorMode) {
          if (action.wallId) this.selectDecorTarget({ type: "wall", id: action.wallId });
          else if (action.slotId) this.selectDecorTarget({ type: "furniture", id: action.slotId });
          return;
        }
        if (action.houseAction === "stairs") this.moveActivePlayerBetweenFloors();
        else if (action.slotId === "gameTable") this.openHouseTableActions();
      };
      canvas.addEventListener("pointerup", onPointerUp);
      canvas.addEventListener("pointercancel", () => { pointerStart = null; });
      canvas.addEventListener("pointerleave", () => {
        if (this.decorMode) this.setDecorHighlight(null);
      });
    },

    hasBlockingModal() {
      return !!document.querySelector(".modal-backdrop.open");
    },

    raycastHouse(event) {
      const canvas = document.getElementById("home3DCanvas");
      if (!canvas || !this.raycaster || !this.camera) return null;
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return null;
      this.pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
      this.pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      return this.raycaster.intersectObjects(this.house.children, true).find(hit => {
        const action = this.getHouseActionTarget(hit.object);
        return action && (this.decorMode
          ? !!(action.wallId || action.slotId)
          : action.houseAction === "stairs" || action.slotId === "gameTable");
      }) || null;
    },

    getHouseActionTarget(object) {
      let current = object;
      let action = null;
      while (current && current !== this.scene) {
        if (current.userData && (current.userData.wallId || current.userData.slotId)) return current.userData;
        if (current.userData && current.userData.houseAction && !action) action = current.userData;
        current = current.parent;
      }
      return action;
    },

    setDecorHighlight(mesh) {
      if (this.highlightedMesh === mesh) return;
      if (this.highlightedMesh && this.highlightedMesh.userData.highlightOriginal) {
        const original = this.highlightedMesh.userData.highlightOriginal;
        const mats = Array.isArray(this.highlightedMesh.material) ? this.highlightedMesh.material : [this.highlightedMesh.material];
        mats.forEach((material, index) => {
          if (material && material.emissive && original[index]) {
            material.emissive.copy(original[index].color);
            material.emissiveIntensity = original[index].intensity;
          }
        });
        delete this.highlightedMesh.userData.highlightOriginal;
      }
      this.highlightedMesh = mesh;
      if (!mesh || !mesh.material) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.userData.highlightOriginal = materials.map(material => ({
        color: material && material.emissive ? material.emissive.clone() : new THREE.Color(0x000000),
        intensity: material && Number.isFinite(material.emissiveIntensity) ? material.emissiveIntensity : 0
      }));
      materials.forEach(material => {
        if (material && material.emissive) {
          material.emissive.setHex(0xfbbf24);
          material.emissiveIntensity = 0.18;
        }
      });
    },

    selectDecorTarget(target) {
      this.clearDecorPreview();
      this.selectedDecorTarget = target;
      this.selectedDecorItemId = null;
      this.renderDecorDrawer();
    },

    setDecorCategory(category) {
      if (!DECOR_CATALOG[category]) return;
      this.clearDecorPreview();
      this.decorCategory = category;
      this.selectedDecorItemId = null;
      this.renderDecorDrawer();
    },

    updateDecorMode() {
      this.decorMode = !this.decorMode;
      const drawer = document.getElementById("home3DDrawer");
      const button = document.getElementById("homeDecorBtn");
      if (drawer) drawer.classList.toggle("open", this.decorMode);
      if (button) button.setAttribute("aria-pressed", String(this.decorMode));
      if (this.decorMode) this.renderDecorDrawer();
      else {
        this.clearDecorPreview();
        this.selectedDecorTarget = null;
        this.setDecorHighlight(null);
      }
      const hint = document.getElementById("home3DHint");
      if (hint) hint.textContent = this.decorMode
        ? "Tap a wall or furniture slot, then choose a finish below. Stair travel is paused."
        : "Tap the staircase to move the selected partner between floors.";
    },

    setActivePartner() {
      const state = this.getHouseState();
      state.activePartner = state.activePartner === "p1" ? "p2" : "p1";
      const button = document.getElementById("homeActivePartnerBtn");
      if (button) button.textContent = "🚶 " + (state.activePartner === "p1" ? appData.p1Name : appData.p2Name);
      if (typeof saveAppData === "function") saveAppData();
    },

    moveActivePlayerBetweenFloors() {
      if (this.decorMode || this.movement || this.hasBlockingModal()) return;
      const state = this.getHouseState();
      const slot = state.activePartner;
      const player = state.players[slot];
      if (!this.avatarMeshes[slot]) return;
      const goingUp = player.floor !== "upstairs";
      const stairs = [];
      for (let index = 0; index <= 10; index++) {
        const t = index / 10;
        stairs.push(new THREE.Vector3(3.35 - t * 2.2, 0.25 + t * 3.28, 3.8 - t * 4.4));
      }
      const destination = goingUp
        ? new THREE.Vector3(0, 3.52, -2.7)
        : new THREE.Vector3(PARTNER_POSITION[slot].x, 0, PARTNER_POSITION[slot].z);
      const path = [this.avatarMeshes[slot].position.clone()];
      if (goingUp) path.push(stairs[0], ...stairs.slice(1), destination);
      else path.push(...stairs.slice().reverse(), destination);
      this.movement = { slot, path, start: performance.now(), duration: 4600, goingUp };
      this.activeRoom = goingUp ? "upstairs" : "living";
      this.focusRoom(this.activeRoom, document.getElementById(goingUp ? "camLoftBtn" : "camLivingBtn"));
    },

    updateHouseMovement(now) {
      if (!this.movement) return;
      const movement = this.movement;
      const progress = Math.min(1, (now - movement.start) / movement.duration);
      const eased = progress * progress * (3 - 2 * progress);
      const totalSegments = movement.path.length - 1;
      const scaled = eased * totalSegments;
      const segment = Math.min(Math.floor(scaled), totalSegments - 1);
      const segmentProgress = scaled - segment;
      const position = movement.path[segment].clone().lerp(movement.path[segment + 1], segmentProgress);
      const avatar = this.avatarMeshes[movement.slot];
      if (avatar) avatar.position.copy(position);
      if (this.controls) {
        const targetY = (movement.goingUp ? 3.52 : 0) + 1.15;
        this.controls.target.lerp(new THREE.Vector3(position.x, targetY, position.z), 0.12);
      }
      if (progress < 1) return;
      const player = this.getHouseState().players[movement.slot];
      player.floor = movement.goingUp ? "upstairs" : "downstairs";
      player.x = position.x;
      player.y = movement.goingUp ? 3.52 : 0;
      player.z = position.z;
      this.movement = null;
      if (typeof saveAppData === "function") saveAppData();
    },

    getActiveCoupon() {
      return (appData.wallet || []).find(item => !item.redeemed && !item.decorRedeemed && /7[- ]?(day|heart)|grand.*coupon/i.test(String(item.title || ""))) || null;
    },

    openHouseTableActions() {
      const drawer = document.getElementById("home3DDrawer");
      if (!drawer || this.decorMode) return;
      drawer.innerHTML =
        '<div class="home-decor-head"><div><strong>🎲 Upstairs Game Table</strong><small>Cards, dice, and date-night games</small></div><button type="button" class="home-decor-done" onclick="document.getElementById(\'home3DDrawer\').classList.remove(\'open\')">Close</button></div>' +
        '<div class="home-table-actions">' +
        '<button type="button" class="btn btn-gold" onclick="Home3D.drawHouseTableCard()">🎴 Draw a Card</button>' +
        '<button type="button" class="btn btn-secondary" onclick="Home3D.rollTableDie()">🎲 Roll Die</button>' +
        '<button type="button" class="btn btn-secondary" onclick="openDeckManager()">🃏 Manage Deck</button>' +
        '<button type="button" class="btn btn-secondary" onclick="launchBoard(\'life\')">🎮 Open Date-Night Board</button>' +
        '</div><div id="homeTableDieResult" class="home-table-die-result" role="status"></div>';
      drawer.classList.add("open");
    },

    drawHouseTableCard() {
      if (typeof drawFilteredCard !== "function" || typeof openCardPresentationModal !== "function") return;
      if (!Array.isArray(deck) || !deck.length) {
        if (typeof showToastBanner === "function") showToastBanner("No cards available", "Add cards in the deck manager first.");
        return;
      }
      const card = drawFilteredCard(null);
      if (card) this.animateCardFlip("romantic", card, true);
    },

    rollTableDie(value, shouldBroadcast) {
      const result = Number(value) || Math.floor(Math.random() * 6) + 1;
      const resultElement = document.getElementById("homeTableDieResult");
      if (resultElement) resultElement.textContent = "🎲 Rolled " + result;
      if (shouldBroadcast !== false && typeof sendNetPacket === "function") {
        sendNetPacket({ type: "TABLE_DIE_ROLL", value: result });
      }
      if (typeof showToastBanner === "function") showToastBanner("🎲 Table Die", "Rolled a " + result + "!");
      return result;
    },

    animateCardFlip(stackCat, card, shouldBroadcast) {
      if (shouldBroadcast !== false && typeof sendNetPacket === "function") {
        sendNetPacket({ type: "TABLE_CARD_FLIP", stackCat, card });
      }
      if (card && typeof openCardPresentationModal === "function") openCardPresentationModal(card, true);
    },

    getDecorItem(itemId) {
      for (const [category, items] of Object.entries(DECOR_CATALOG)) {
        const item = items.find(entry => entry.id === itemId);
        if (item) return { category, item };
      }
      return null;
    },

    renderDecorDrawer() {
      const drawer = document.getElementById("home3DDrawer");
      if (!drawer) return;
      const categoryLabels = { wallPaint: "Wall Paint", wallpaper: "Wallpaper", tables: "Tables", fireplaces: "Fireplaces" };
      const target = this.selectedDecorTarget;
      const targetLabel = target ? (target.type === "wall" ? target.id.replaceAll("_", " ") : target.id.replace(/([A-Z])/g, " $1")) : "Tap a wall or furniture slot";
      const items = DECOR_CATALOG[this.decorCategory] || [];
      const coupon = this.getActiveCoupon();
      const cards = items.map(item => {
        const owned = (appData.ownedDecor || []).includes(item.id);
        const swatch = item.color ? '<span class="decor-item-swatch" style="--decor-swatch:' + item.color + ';"></span>' : '<span class="decor-item-swatch decor-furniture-preview">' + (item.style === "marble" ? "◇" : item.style === "modern" ? "▱" : "▤") + '</span>';
        const canPreview = this.getDecorTargetCompatibility(this.decorCategory, target);
        let actions = '<button type="button" class="home-decor-small-btn" onclick="Home3D.previewDecorItem(\'' + item.id + '\')" ' + (canPreview ? "" : "disabled") + '>Preview</button>';
        if (owned) {
          actions += '<button type="button" class="home-decor-small-btn is-primary" onclick="Home3D.equipDecorItem(\'' + item.id + '\')" ' + (canPreview ? "" : "disabled") + '>Equip</button>';
        } else {
          actions += '<button type="button" class="home-decor-small-btn is-primary" onclick="Home3D.purchaseDecorItem(\'' + item.id + '\', false)" ' + (canPreview ? "" : "disabled") + '>Buy · ' + item.cost + ' 🪙</button>';
          if (coupon) actions += '<button type="button" class="home-decor-small-btn" onclick="Home3D.purchaseDecorItem(\'' + item.id + '\', true)" ' + (canPreview ? "" : "disabled") + '>Apply Coupon · ' + Math.ceil(item.cost / 2) + ' 🪙</button>';
        }
        return '<article class="home-decor-card">' + swatch + '<div class="home-decor-card-copy"><strong>' + this.escapeHtml(item.name) + '</strong><small>' + (owned ? "Owned" : (item.cost === 0 ? "Free starter" : item.cost + " Love Coins")) + '</small></div><div class="home-decor-card-actions">' + actions + '</div></article>';
      }).join("");
      const wallButton = (this.decorCategory === "wallPaint" || this.decorCategory === "wallpaper")
        ? '<button type="button" class="home-decor-all-btn" onclick="Home3D.applyDecorToAllWalls()">Apply to All Walls</button>'
        : "";
      drawer.innerHTML =
        '<div class="home-decor-head"><div><strong>🛋️ Decorate Mode</strong><small>Selected: ' + this.escapeHtml(targetLabel) + '</small></div><button type="button" class="home-decor-done" onclick="Home3D.toggleDecorMode()">Done</button></div>' +
        '<div class="home-decor-tabs">' + Object.keys(categoryLabels).map(category =>
          '<button type="button" class="home-decor-tab ' + (category === this.decorCategory ? "active" : "") + '" onclick="Home3D.setDecorCategory(\'' + category + '\')">' + categoryLabels[category] + '</button>'
        ).join("") + '</div>' +
        (coupon ? '<div class="home-decor-coupon">🎟️ 7-Day Coupon ready · 50% off one decor purchase</div>' : "") +
        wallButton + '<div class="home-decor-list">' + cards + '</div>';
    },

    previewDecorItem(itemId) {
      const found = this.getDecorItem(itemId);
      if (!found || !this.getDecorTargetCompatibility(found.category, this.selectedDecorTarget)) return;
      this.clearDecorPreview();
      this.selectedDecorItemId = itemId;
      const target = Object.assign({}, this.selectedDecorTarget);
      if (target.type === "wall") {
        const mesh = this.wallMeshes[target.id];
        this.decorPreview = { target, previous: appData.wallStyles[target.id] || null };
        this.applyWallStyle(mesh, found.category === "wallPaint"
          ? { color: found.item.color }
          : { color: found.item.color, accent: found.item.accent, pattern: found.item.pattern });
      } else if (target.type === "furniture") {
        const previous = appData.equippedFurniture[target.id] || "table_starter";
        this.decorPreview = { target, previous };
        this.rebuildFurnitureSlot(target.id, itemId);
      }
    },

    clearDecorPreview() {
      if (!this.decorPreview) return;
      const preview = this.decorPreview;
      if (preview.target.type === "wall") {
        this.applyWallStyle(this.wallMeshes[preview.target.id], preview.previous);
      } else if (preview.target.type === "furniture") {
        this.rebuildFurnitureSlot(preview.target.id, preview.previous);
      }
      this.decorPreview = null;
    },

    applyDecorItem(itemId, target, save) {
      const found = this.getDecorItem(itemId);
      if (!found || !target) return false;
      if (target.type === "wall" && (found.category === "wallPaint" || found.category === "wallpaper")) {
        appData.wallStyles[target.id] = found.category === "wallPaint"
          ? { color: found.item.color }
          : { color: found.item.color, accent: found.item.accent, pattern: found.item.pattern };
        this.applyWallStyle(this.wallMeshes[target.id], appData.wallStyles[target.id]);
      } else if (target.type === "furniture" && ((target.id === "fireplace") === (found.category === "fireplaces"))) {
        appData.equippedFurniture[target.id] = itemId;
        this.rebuildFurnitureSlot(target.id, itemId);
      } else return false;
      if (save && typeof saveAppData === "function") saveAppData();
      return true;
    },

    equipDecorItem(itemId) {
      if (!(appData.ownedDecor || []).includes(itemId)) return;
      this.clearDecorPreview();
      if (!this.applyDecorItem(itemId, this.selectedDecorTarget, true)) return;
      this.selectedDecorItemId = itemId;
      this.renderDecorDrawer();
    },

    purchaseDecorItem(itemId, useCoupon) {
      const found = this.getDecorItem(itemId);
      if (!found || !this.selectedDecorTarget) return;
      if ((appData.ownedDecor || []).includes(itemId)) return this.equipDecorItem(itemId);
      let price = found.item.cost;
      let coupon = null;
      if (useCoupon) {
        coupon = this.getActiveCoupon();
        if (!coupon) return;
        price = Math.ceil(price / 2);
      }
      if ((Number(appData.coins) || 0) < price) {
        if (typeof showToastBanner === "function") showToastBanner("Not enough Love Coins", "Earn or save coins before purchasing this decor.");
        return;
      }
      if (!this.getDecorTargetCompatibility(found.category, this.selectedDecorTarget)) return;
      if (coupon) {
        coupon.redeemed = true;
        coupon.decorRedeemed = true;
      }
      appData.coins -= price;
      appData.stats.coinsSpent = (appData.stats.coinsSpent || 0) + price;
      appData.ownedDecor.push(itemId);
      this.clearDecorPreview();
      this.applyDecorItem(itemId, this.selectedDecorTarget, false);
      this.selectedDecorItemId = itemId;
      if (typeof saveAppData === "function") saveAppData();
      this.renderDecorDrawer();
    },

    applyDecorToAllWalls() {
      if (!this.selectedDecorTarget || this.selectedDecorTarget.type !== "wall") return;
      const item = this.getDecorItem(this.selectedDecorItemId);
      if (!item) {
        if (typeof showToastBanner === "function") showToastBanner("Choose a wall finish first", "Preview, buy, or equip a paint/wallpaper style before applying it to every wall.");
        return;
      }
      if (!(appData.ownedDecor || []).includes(item.item.id)) {
        if (typeof showToastBanner === "function") showToastBanner("Decor item not owned", "Buy or equip this finish before applying it to all walls.");
        return;
      }
      this.clearDecorPreview();
      Object.keys(this.wallMeshes).forEach(wallId => {
        this.applyDecorItem(item.item.id, { type: "wall", id: wallId }, false);
      });
      if (typeof saveAppData === "function") saveAppData();
      this.renderDecorDrawer();
    },

    getDecorTargetCompatibility(category, target) {
      if (!target) return false;
      if (target.type === "wall") return category === "wallPaint" || category === "wallpaper";
      if (target.type === "furniture") return target.id === "fireplace" ? category === "fireplaces" : category === "tables";
      return false;
    },

    createFallbackAvatar(slot) {
      const avatar = new THREE.Group();
      const outfit = new THREE.MeshStandardMaterial({ color: slot === "p1" ? 0xf43f5e : 0x38bdf8, roughness: 0.72 });
      const skin = new THREE.MeshStandardMaterial({ color: 0xd8a27e, roughness: 0.82 });
      outfit.userData.studioGroup = "outfit";
      outfit.userData.studioBaseColor = outfit.color.clone();
      outfit.userData.studioBaseMap = null;
      skin.userData.studioGroup = "body";
      skin.userData.studioBaseColor = skin.color.clone();
      skin.userData.studioBaseMap = null;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.92, 12), outfit);
      body.position.y = 0.75;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), skin);
      head.position.y = 1.38;
      avatar.add(body, head);
      const player = this.getHouseState().players[slot];
      avatar.position.set(player.x, player.y, player.z);
      avatar.name = "characterStudio-" + slot + "-fallback";
      return avatar;
    },

    createFallbackStudioAvatar(slot) {
      const avatar = new THREE.Group();
      const outfit = new THREE.MeshStandardMaterial({ color: slot === "p1" ? 0xf43f5e : 0x38bdf8, roughness: 0.72 });
      const skin = new THREE.MeshStandardMaterial({ color: 0xd8a27e, roughness: 0.82 });
      const hair = new THREE.MeshStandardMaterial({ color: 0x6b3f2a, roughness: 0.86 });
      outfit.userData.studioGroup = "outfit";
      outfit.userData.studioBaseColor = outfit.color.clone();
      outfit.userData.studioBaseMap = null;
      skin.userData.studioGroup = "body";
      skin.userData.studioBaseColor = skin.color.clone();
      skin.userData.studioBaseMap = null;
      hair.userData.studioGroup = "hair";
      hair.userData.studioBaseColor = hair.color.clone();
      hair.userData.studioBaseMap = null;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.92, 12), outfit);
      body.position.y = 0.75;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 10), skin);
      neck.position.y = 1.25;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), skin);
      head.position.y = 1.48;
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.245, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), hair);
      hairCap.position.y = 1.56;
      avatar.add(body, neck, head, hairCap);
      avatar.name = "characterStudio-" + slot + "-procedural-fallback";
      return avatar;
    },

    resize() {
      if (!this.renderer || !this.camera) return;
      const width = Math.max(window.innerWidth, 1);
      const height = Math.max(window.innerHeight, 1);
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    },

    renderLoop() {
      const render = () => {
        const now = performance.now();
        this.updateHouseMovement(now);
        if (this.cameraMotion && this.camera && this.controls) {
          const motion = this.cameraMotion;
          const progress = Math.min(1, (now - motion.start) / motion.duration);
          const eased = progress * progress * (3 - 2 * progress);
          this.camera.position.copy(motion.fromPosition).lerp(motion.toPosition, eased);
          this.controls.target.copy(motion.fromTarget).lerp(motion.toTarget, eased);
          if (progress >= 1) this.cameraMotion = null;
        }
        if (this.controls) this.controls.update();
        if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
        requestAnimationFrame(render);
      };
      render();
    },

    disposeModel(model) {
      if (!model) return;
      model.traverse(object => {
        if (!object.isMesh) return;
        if (object.geometry) object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.filter(Boolean).forEach(material => {
          Object.keys(material).forEach(key => {
            const value = material[key];
            if (value && value.isTexture && !Object.values(this.studio.textures).includes(value)) value.dispose();
          });
          material.dispose();
        });
      });
    },

    loadAvatar(slot, modelPath) {
      const path = this.models.some(model => model.path === modelPath) ? modelPath : "";
      const state = this.getCharacterState();
      const token = ++this.loadTokens[slot];
      if (this.loadedPaths[slot] === path) {
        const avatar = this.avatarMeshes[slot];
        if (avatar) this.applyStyleToModel(avatar.children[0] || avatar, state[slot].style);
        return;
      }
      this.loadedPaths[slot] = "";
      const currentAvatar = this.avatarMeshes[slot];
      if (currentAvatar) {
        this.scene.remove(currentAvatar);
        this.disposeModel(currentAvatar);
        this.avatarMeshes[slot] = null;
      }
      if (!path || !this.loader) {
        this.avatarMeshes[slot] = this.createFallbackAvatar(slot);
        this.scene.add(this.avatarMeshes[slot]);
        this.setStatus("Using a clean procedural character fallback.", false);
        return;
      }

      this.setStatus("Loading " + (slot === "p1" ? appData.p1Name : appData.p2Name) + "'s avatar…", false);
      this.loader.load("./" + path, gltf => {
        const model = gltf.scene;
        if (token !== this.loadTokens[slot]) {
          this.disposeModel(model);
          return;
        }
        model.updateMatrixWorld(true);
        const originalBounds = new THREE.Box3().setFromObject(model);
        const originalSize = new THREE.Vector3();
        originalBounds.getSize(originalSize);
        if (!Number.isFinite(originalSize.y) || originalSize.y <= 0) {
          this.disposeModel(model);
          this.setStatus("The selected model has no measurable height.", true);
          return;
        }
        model.scale.multiplyScalar(TARGET_HEIGHT / originalSize.y);
        model.updateMatrixWorld(true);
        const bounds = new THREE.Box3().setFromObject(model);
        const center = new THREE.Vector3();
        bounds.getCenter(center);
        model.position.set(-center.x, -bounds.min.y, -center.z);
        model.name = "characterStudio-" + slot;
        this.prepareStudioMaterials(model);
        this.applyStyleToModel(model, state[slot].style);
        const avatar = new THREE.Group();
        avatar.name = "characterStudio-" + slot;
        avatar.add(model);
        const player = this.getHouseState().players[slot];
        avatar.position.set(player.x, player.y, player.z);
        if (currentAvatar) {
          this.scene.remove(currentAvatar);
          this.disposeModel(currentAvatar);
        }
        this.scene.add(avatar);
        this.avatarMeshes[slot] = avatar;
        this.loadedPaths[slot] = path;
        this.setStatus("Both avatars are ready in the home scene.", false);
      }, undefined, error => {
        if (token !== this.loadTokens[slot]) return;
        this.avatarMeshes[slot] = this.createFallbackAvatar(slot);
        this.scene.add(this.avatarMeshes[slot]);
        this.setStatus("That GLB is not available yet; using a clean procedural character fallback.", false);
      });
    },

    syncVisuals() {
      if (!this.scene) return;
      this.syncHouseState(false);
      if (!this.models.length || !this.loader) return;
      const state = this.getCharacterState();
      this.loadAvatar("p1", state.p1.model);
      this.loadAvatar("p2", state.p2.model);
      this.syncModalFields();
    },

    init() {
      if (this.initPromise) return this.initPromise;
      this.statusElement = document.getElementById("characterStudioStatus");
      this.initPromise = (async () => {
        try {
          await this.ensureThreeAndLoaders();
          this.setupScene();
          try {
            await this.loadModelMap();
            this.syncVisuals();
          } catch (error) {
            console.error("Home3D avatar catalog initialization failed:", error);
            this.setStatus("House and starter avatars are ready; avatar models could not be loaded: " + (error.message || String(error)), true);
          }
        } catch (error) {
          console.error("Home3D initialization failed:", error);
          this.setStatus(error.message || String(error), true);
          this.initPromise = null;
        }
      })();
      return this.initPromise;
    },

    save() {
      const slot = this.studio.partner;
      const nameInput = document.getElementById(slot === "p1" ? "characterStudioP1Name" : "characterStudioP2Name");
      const modelInput = document.getElementById(slot === "p1" ? "characterStudioP1Model" : "characterStudioP2Model");
      const name = nameInput.value.trim();
      const model = modelInput.value;
      if (!name) {
        this.setStatus("Please enter a name for this partner.", true);
        return;
      }
      if (!this.models.some(item => item.path === model)) {
        this.setStatus("Choose a valid GLB model for this partner.", true);
        return;
      }

      const draft = this.studio.draft || this.getStudioDraft();
      const current = appData.characterStudio && appData.characterStudio[slot];
      const timestamp = Math.max(Date.now(), (Number(current && current.updatedAt) || 0) + 1);
      const avatar = {
        name,
        model,
        style: Object.assign({}, DEFAULT_STYLE, draft[slot]),
        ready: true,
        updatedAt: timestamp
      };
      appData[slot === "p1" ? "p1Name" : "p2Name"] = name;
      appData.characterStudio = Object.assign({}, appData.characterStudio || {}, { [slot]: avatar });
      if (typeof syncPartnerNames === "function") syncPartnerNames(false);
      if (typeof saveAppData === "function") saveAppData(false);
      if (typeof sendNetPacket === "function") sendNetPacket({ type: "AVATAR_SYNC", slot, name, avatar, updatedAt: timestamp });
      this.syncVisuals();
      this.stopStatusHeartbeat();
      this.setAvatarStatus(slot, "ready", true);
      if (this.studio.flow === "both" && slot === "p1") {
        this.activateEditor("p2");
        this.setAvatarStatus("p2", "customizing", true);
        this.startStatusHeartbeat("p2");
        this.openStudioPreview();
        return;
      }
      document.getElementById("characterStudioModal").classList.remove("open");
      this.closeStudioPreview();
    },

    toggleDecorMode() {
      this.updateDecorMode();
    },

    focusRoom(roomName, button) {
      this.activeRoom = roomName;
      if (roomName === "garage") this.syncGarageCars();
      const focus = {
        living: { x: 0, y: 4.2, z: 10.8, targetY: 1.25, targetZ: -0.3 },
        bedroom: { x: -12, y: 4.2, z: 10.8, targetY: 1.25, targetZ: -0.3 },
        garage: { x: 12, y: 4.2, z: 10.8, targetY: 1.25, targetZ: -0.3 },
        pet: { x: -3.5, y: 4.2, z: 10.8, targetY: 1.25, targetZ: 2.65 },
        upstairs: { x: 5, y: 7, z: 9, targetX: 2, targetY: 2.4, targetZ: 0 }
      }[roomName] || { x: 0, y: 4.2, z: 10.8, targetY: 1.25, targetZ: -0.3 };
      if (this.camera && this.controls) {
        this.cameraMotion = {
          fromPosition: this.camera.position.clone(),
          toPosition: new THREE.Vector3(focus.x, focus.y, focus.z),
          fromTarget: this.controls.target.clone(),
          toTarget: new THREE.Vector3(focus.targetX === undefined ? focus.x : focus.targetX, focus.targetY, focus.targetZ),
          start: performance.now(),
          duration: 800
        };
      } else if (this.camera) {
        this.camera.position.set(focus.x, focus.y, focus.z);
        this.camera.lookAt(focus.targetX === undefined ? focus.x : focus.targetX, focus.targetY, focus.targetZ);
      }
      document.querySelectorAll(".home3d-cam-bar .home3d-pill").forEach(item => item.classList.remove("active"));
      if (button) button.classList.add("active");
      this.resize();
    }
  };

  function createStudioModal() {
    const markup = `
      <div class="modal-backdrop" id="characterStudioSelection">
        <div class="modal character-studio-selection" role="dialog" aria-modal="true" aria-labelledby="characterStudioSelectionTitle">
          <h2 id="characterStudioSelectionTitle">Who is setting up?</h2>
          <p>Choose whose avatar to edit on this phone.</p>
          <p id="characterStudioSelectionStatus" class="character-studio-selection-status" role="status" aria-live="polite"></p>
          <div class="character-studio-choice-list">
            <button type="button" class="btn btn-gold" onclick="Home3D.beginSetup('p1')">Partner 1</button>
            <button type="button" class="btn btn-gold" onclick="Home3D.beginSetup('p2')">Partner 2</button>
            <button type="button" class="btn btn-secondary" onclick="Home3D.beginSetup('both')">Set up both on this phone</button>
          </div>
          <button type="button" class="btn btn-secondary character-studio-selection-cancel" onclick="document.getElementById('characterStudioSelection').classList.remove('open')">Cancel</button>
        </div>
      </div>
      <div class="modal-backdrop" id="characterStudioModal">
        <div class="modal character-studio-modal" role="dialog" aria-modal="true" aria-labelledby="characterStudioTitle">
          <div class="character-studio-heading">
            <h2 id="characterStudioTitle">👤 Character Creation Studio</h2>
            <span class="character-studio-editing-badge" id="characterStudioEditingPartner"></span>
            <button type="button" class="btn btn-secondary" aria-label="Close character studio" onclick="Home3D.closeEditor()">✕</button>
          </div>
          <p class="character-studio-intro">Shape each avatar and preview the result before saving. Drag the preview to turn; zoom is limited for a close studio view.</p>
          <p class="character-studio-other-status" id="characterStudioOtherStatus" aria-live="polite"></p>
          <div class="character-studio-layout">
            <section class="character-studio-preview-panel" aria-label="Live character preview">
              <div class="character-studio-preview-head">
                <strong>Live preview</strong>
                <select id="characterStudioPreviewPartner" aria-label="Choose partner to preview" onchange="Home3D.setStudioPartner(this.value)">
                  <option value="p1">Partner 1</option><option value="p2">Partner 2</option>
                </select>
              </div>
              <canvas id="characterStudioPreview" aria-label="Interactive 3D character preview"></canvas>
              <small>Drag to rotate · scroll for slight zoom</small>
            </section>
            <div class="character-studio-options">
              <details open>
                <summary>Appearance</summary>
                <div class="character-studio-fields" id="characterStudioFields">
                  <label data-avatar-slot="p1">Partner 1 name<input id="characterStudioP1Name" type="text" maxlength="60" /></label>
                  <label data-avatar-slot="p1">Partner 1 model<select id="characterStudioP1Model" aria-label="Partner 1 GLB model"></select></label>
                  <label data-avatar-slot="p2">Partner 2 name<input id="characterStudioP2Name" type="text" maxlength="60" /></label>
                  <label data-avatar-slot="p2">Partner 2 model<select id="characterStudioP2Model" aria-label="Partner 2 GLB model"></select></label>
                </div>
              </details>
              <details open>
                <summary>Hair</summary>
                <div class="character-studio-swatches" aria-label="Hair color">
                  <button type="button" class="studio-color-swatch" style="--swatch:#2b1d18" title="Espresso" aria-label="Espresso hair" data-style-group="hairColor" data-style-value="#2b1d18"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#6b3f2a" title="Chestnut" aria-label="Chestnut hair" data-style-group="hairColor" data-style-value="#6b3f2a"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#c58b45" title="Honey" aria-label="Honey hair" data-style-group="hairColor" data-style-value="#c58b45"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#f2d6a2" title="Blonde" aria-label="Blonde hair" data-style-group="hairColor" data-style-value="#f2d6a2"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#a855f7" title="Violet" aria-label="Violet hair" data-style-group="hairColor" data-style-value="#a855f7"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#f472b6" title="Rose" aria-label="Rose hair" data-style-group="hairColor" data-style-value="#f472b6"></button>
                </div>
              </details>
              <details open>
                <summary>Outfit</summary>
                <div class="character-studio-swatches" aria-label="Outfit color">
                  <button type="button" class="studio-color-swatch" style="--swatch:#f43f5e" title="Rose" aria-label="Rose outfit" data-style-group="outfitColor" data-style-value="#f43f5e"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#38bdf8" title="Sky" aria-label="Sky outfit" data-style-group="outfitColor" data-style-value="#38bdf8"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#34d399" title="Mint" aria-label="Mint outfit" data-style-group="outfitColor" data-style-value="#34d399"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#fbbf24" title="Gold" aria-label="Gold outfit" data-style-group="outfitColor" data-style-value="#fbbf24"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#a78bfa" title="Lilac" aria-label="Lilac outfit" data-style-group="outfitColor" data-style-value="#a78bfa"></button>
                  <button type="button" class="studio-color-swatch" style="--swatch:#f8fafc" title="Ivory" aria-label="Ivory outfit" data-style-group="outfitColor" data-style-value="#f8fafc"></button>
                </div>
                <label class="character-studio-range">Body proportions <input id="characterStudioBodyScale" type="range" min="0.88" max="1.12" step="0.01" value="1" /></label>
              </details>
              <details open>
                <summary>Textures</summary>
                <div class="character-studio-textures" aria-label="Outfit texture">
                  <button type="button" class="studio-texture-swatch" data-style-group="texture" data-style-value="plain"><span class="texture-preview texture-plain"></span><small>Plain</small></button>
                  <button type="button" class="studio-texture-swatch" data-style-group="texture" data-style-value="weave"><span class="texture-preview texture-weave"></span><small>Weave</small></button>
                  <button type="button" class="studio-texture-swatch" data-style-group="texture" data-style-value="dots"><span class="texture-preview texture-dots"></span><small>Dots</small></button>
                </div>
              </details>
            </div>
          </div>
          <div id="characterStudioStatus" role="status" aria-live="polite" style="font-size:0.76rem;min-height:1.2em;margin-bottom:10px;"></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" onclick="Home3D.closeEditor()">Cancel</button>
            <button type="button" class="btn btn-gold" onclick="Home3D.save()">Save & Sync Avatar</button>
          </div>
        </div>
      </div>`;
    document.body.insertAdjacentHTML("beforeend", markup);
    const modal = document.getElementById("characterStudioModal");
    modal.addEventListener("click", event => {
      if (event.target === modal) {
        Home3D.closeEditor();
      }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && modal.classList.contains("open")) {
        Home3D.closeEditor();
      }
    });
    modal.addEventListener("click", event => {
      const swatch = event.target.closest("[data-style-group]");
      if (swatch) Home3D.setStudioOption(swatch.dataset.styleGroup, swatch.dataset.styleValue, true);
    });
    modal.addEventListener("pointerover", event => {
      const swatch = event.target.closest("[data-style-group]");
      if (swatch && !swatch.contains(event.relatedTarget)) Home3D.setStudioOption(swatch.dataset.styleGroup, swatch.dataset.styleValue, false);
    });
    modal.addEventListener("pointerout", event => {
      const swatch = event.target.closest("[data-style-group]");
      if (swatch && !swatch.contains(event.relatedTarget)) Home3D.applyStudioStyle();
    });
    modal.addEventListener("focusin", event => {
      const swatch = event.target.closest("[data-style-group]");
      if (swatch) Home3D.setStudioOption(swatch.dataset.styleGroup, swatch.dataset.styleValue, false);
    });
    modal.addEventListener("focusout", event => {
      if (event.target.closest("[data-style-group]")) Home3D.applyStudioStyle();
    });
    document.getElementById("characterStudioBodyScale").addEventListener("input", event => {
      Home3D.setStudioOption("bodyScale", Number(event.target.value), true);
    });
    ["characterStudioP1Model", "characterStudioP2Model"].forEach(id => {
      document.getElementById(id).addEventListener("change", () => {
        if (Home3D.studio.partner === (id.includes("P1") ? "p1" : "p2")) Home3D.loadStudioAvatar();
      });
    });
  }

  window.Home3D = Home3D;
  window.openCharacterStudio = function () {
    document.getElementById("characterStudioSelectionStatus").textContent = "";
    document.getElementById("characterStudioSelection").classList.add("open");
  };

  createStudioModal();
  Home3D.init();
})();
