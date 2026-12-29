(function () {
  "use strict";

  const TARGET_HEIGHT = 1.65;
  const PARTNER_X = { p1: -0.5, p2: 0.5 };
  const DRACO_DECODER_PATH = "https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/libs/draco/";
  const Home3D = {
    scene: null,
    camera: null,
    renderer: null,
    avatarMeshes: { p1: null, p2: null },
    loadedPaths: { p1: "", p2: "" },
    loadTokens: { p1: 0, p2: 0 },
    models: [],
    loader: null,
    statusElement: null,
    initialized: false,
    initPromise: null,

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
      if (!window.THREE.GLTFLoader) {
        try {
          await this.loadScript("./GLTFLoader.js");
        } catch (localError) {
          await this.loadScript("https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js");
        }
      }
      if (!window.THREE.DRACOLoader) {
        try {
          await this.loadScript("./DRACOLoader.js");
        } catch (localError) {
          await this.loadScript("https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/DRACOLoader.js");
        }
      }

      this.loader = new THREE.GLTFLoader();
      const dracoLoader = new THREE.DRACOLoader();
      dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
      this.loader.setDRACOLoader(dracoLoader);
    },

    async loadModelMap() {
      const response = await fetch("./asset_map.json");
      if (!response.ok) throw new Error("Asset map request failed (HTTP " + response.status + ").");
      const assetMap = await response.json();
      if (!Array.isArray(assetMap.models)) throw new Error("Asset map does not contain a model list.");
      this.models = assetMap.models.filter(model =>
        model && typeof model.path === "string" &&
        /^models\//i.test(model.path) && /\.glb$/i.test(model.path)
      );
      if (!this.models.length) throw new Error("No GLB models were found under models/.");
      this.populateModelSelects();
    },

    getCharacterState() {
      if (!appData.characterStudio || typeof appData.characterStudio !== "object") {
        appData.characterStudio = {};
      }
      const models = this.models;
      const findModel = pattern => models.find(model => pattern.test(model.path));
      const defaultP1 = findModel(/quaternius_cc0_female_character_809\.glb$/i) || models[0];
      const defaultP2 = findModel(/quaternius_cc0_male_character_810\.glb$/i) || models[1] || models[0];
      const state = appData.characterStudio;
      state.p1 = state.p1 && typeof state.p1 === "object" ? state.p1 : {};
      state.p2 = state.p2 && typeof state.p2 === "object" ? state.p2 : {};
      if (!state.p1.model || !models.some(model => model.path === state.p1.model)) state.p1.model = defaultP1.path;
      if (!state.p2.model || !models.some(model => model.path === state.p2.model)) state.p2.model = defaultP2.path;
      return state;
    },

    populateModelSelects() {
      const modelsByCategory = new Map();
      this.models.forEach(model => {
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
      this.camera.position.set(0, 3.1, 6.2);
      this.camera.lookAt(0, 1.05, 0);

      this.scene.add(new THREE.HemisphereLight(0xffe6f0, 0x261525, 1.65));
      const keyLight = new THREE.DirectionalLight(0xfff1d0, 2.0);
      keyLight.position.set(-3, 7, 5);
      this.scene.add(keyLight);
      const fillLight = new THREE.DirectionalLight(0xc4b5fd, 0.9);
      fillLight.position.set(4, 4, -3);
      this.scene.add(fillLight);

      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 80),
        new THREE.MeshStandardMaterial({ color: 0x342131, roughness: 0.88, metalness: 0.05 })
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.035;
      this.scene.add(floor);
      const platform = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 1.55, 0.08, 48),
        new THREE.MeshStandardMaterial({ color: 0x6d3656, roughness: 0.5, metalness: 0.25 })
      );
      platform.position.y = 0.01;
      this.scene.add(platform);

      this.initialized = true;
      this.resize();
      this.renderLoop();
      window.addEventListener("resize", () => this.resize());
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
            if (value && value.isTexture) value.dispose();
          });
          material.dispose();
        });
      });
    },

    loadAvatar(slot, modelPath) {
      const path = this.models.some(model => model.path === modelPath) ? modelPath : "";
      const token = ++this.loadTokens[slot];
      if (this.loadedPaths[slot] === path) return;
      if (this.avatarMeshes[slot]) {
        this.scene.remove(this.avatarMeshes[slot]);
        this.disposeModel(this.avatarMeshes[slot]);
        this.avatarMeshes[slot] = null;
      }
      this.loadedPaths[slot] = "";
      if (!path) return;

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
        model.position.set(PARTNER_X[slot] - center.x, -bounds.min.y, -center.z);
        model.name = "characterStudio-" + slot;
        this.scene.add(model);
        this.avatarMeshes[slot] = model;
        this.loadedPaths[slot] = path;
        this.setStatus("Both avatars are ready in the home scene.", false);
      }, undefined, error => {
        if (token !== this.loadTokens[slot]) return;
        this.loadedPaths[slot] = "";
        this.setStatus("Could not load " + path + ": " + (error && error.message ? error.message : "model load failed"), true);
      });
    },

    syncVisuals() {
      if (!this.models.length || !this.loader || !this.scene) return;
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
          await this.loadModelMap();
          await this.ensureThreeAndLoaders();
          this.setupScene();
          this.syncVisuals();
        } catch (error) {
          this.setStatus(error.message || String(error), true);
          this.initPromise = null;
        }
      })();
      return this.initPromise;
    },

    save() {
      const p1Name = document.getElementById("characterStudioP1Name").value.trim();
      const p2Name = document.getElementById("characterStudioP2Name").value.trim();
      const p1Model = document.getElementById("characterStudioP1Model").value;
      const p2Model = document.getElementById("characterStudioP2Model").value;
      if (!p1Name || !p2Name) {
        this.setStatus("Please enter a name for both partners.", true);
        return;
      }
      if (!this.models.some(model => model.path === p1Model) || !this.models.some(model => model.path === p2Model)) {
        this.setStatus("Choose a valid GLB model for each partner.", true);
        return;
      }

      appData.p1Name = p1Name;
      appData.p2Name = p2Name;
      appData.characterStudio = { p1: { model: p1Model }, p2: { model: p2Model } };
      if (typeof syncPartnerNames === "function") syncPartnerNames(false);
      if (typeof saveAppData === "function") saveAppData(false);
      if (typeof sendNetPacket === "function") sendNetPacket({ type: "APP_DATA", data: appData });
      this.syncVisuals();
      document.getElementById("characterStudioModal").classList.remove("open");
    },

    toggleDecorMode() {
      openCharacterStudio();
    },

    focusRoom() {
      this.resize();
    }
  };

  function createStudioModal() {
    const markup = `
      <div class="modal-backdrop" id="characterStudioModal">
        <div class="modal" style="max-width:680px;border-color:#f43f5e;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <h2 style="margin:0;color:#fda4af;">👤 Character Creation Studio</h2>
            <button type="button" class="btn btn-secondary" style="padding:4px 9px;" onclick="document.getElementById('characterStudioModal').classList.remove('open')">✕</button>
          </div>
          <p style="font-size:0.8rem;color:var(--muted);margin:0 0 12px;">Choose partner names and GLB models. Avatars are scaled to 1.65 units and placed together in the home scene.</p>
          <div class="grid-2" style="margin-bottom:10px;">
            <label style="font-size:0.78rem;">Partner 1 name
              <input id="characterStudioP1Name" type="text" maxlength="60" style="margin-top:4px;" />
              <select id="characterStudioP1Model" aria-label="Partner 1 GLB model" style="margin-top:6px;"></select>
            </label>
            <label style="font-size:0.78rem;">Partner 2 name
              <input id="characterStudioP2Name" type="text" maxlength="60" style="margin-top:4px;" />
              <select id="characterStudioP2Model" aria-label="Partner 2 GLB model" style="margin-top:6px;"></select>
            </label>
          </div>
          <div id="characterStudioStatus" role="status" aria-live="polite" style="font-size:0.76rem;min-height:1.2em;margin-bottom:10px;"></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" onclick="document.getElementById('characterStudioModal').classList.remove('open')">Cancel</button>
            <button type="button" class="btn btn-gold" onclick="Home3D.save()">Save & Sync Avatars</button>
          </div>
        </div>
      </div>`;
    document.body.insertAdjacentHTML("beforeend", markup);
    const modal = document.getElementById("characterStudioModal");
    modal.addEventListener("click", event => {
      if (event.target === modal) modal.classList.remove("open");
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape") modal.classList.remove("open");
    });
  }

  window.Home3D = Home3D;
  window.openCharacterStudio = function () {
    const modal = document.getElementById("characterStudioModal");
    if (modal) modal.classList.add("open");
    Home3D.syncModalFields();
    if (!Home3D.initialized) Home3D.init();
  };

  createStudioModal();
  Home3D.init();
})();
