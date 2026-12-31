import shutil
from pathlib import Path

ROOT = Path.cwd()
index_path = ROOT / "index.html"

if not index_path.exists():
    raise SystemExit("index.html not found in " + str(ROOT))

shutil.copy2(index_path, ROOT / "index.html.pre_upgrade.bak")
html = index_path.read_text(encoding="utf-8")

# 1. Add Team Warning banner & 1-Time Swap support inside #petAdoptionModal
old_pet_desc = 'Pick a free companion to live in your 3D Home\'s Pet Corner & walk tracks with your Sims. You can adopt more breeds/skins later with Love Coins!'
new_pet_desc = (
    '<strong style="color:#fde047;">🤝 Your First Test as a Team!</strong> Agree on your starter Cat or Dog together—or if one partner picks before discussing, '
    'you get <strong>ONE free swap</strong> in the Pet Corner before extra pets cost Love Coins!'
)
if old_pet_desc in html:
    html = html.replace(old_pet_desc, new_pet_desc, 1)

# 2. Add First-Time Character Creator Modal right before #petAdoptionModal
char_creator_modal = """
<!-- FIRST-TIME CHARACTER CREATOR MODAL -->
<div class="modal-backdrop" id="charCreatorModal">
  <div class="modal" style="max-width:490px; border-color:#f43f5e;">
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
      <h2 style="margin:0; color:#fda4af;">✨ Create Your Sim & Profile</h2>
      <button class="btn btn-secondary" style="padding:4px 9px;" onclick="finishCharacterCreation(true)">Skip</button>
    </div>
    <p style="font-size:0.8rem; color:var(--muted); margin-top:0;">Customize your partner name, avatar style (realistic 3D model or stylized animated Sim), hair, and starter outfit.</p>
    <div style="display:grid; gap:8px; margin-bottom:10px;">
      <label style="font-size:0.78rem;">Your Name:
        <input type="text" id="ccPartnerName" placeholder="Enter your name..." style="margin-top:3px;" />
      </label>
      <label style="font-size:0.78rem;">Which Partner Are You on This Phone?
        <select id="ccPartnerSlot" style="margin-top:3px;">
          <option value="p1">Partner 1 (Left / Host)</option>
          <option value="p2">Partner 2 (Right / Guest)</option>
        </select>
      </label>
      <label style="font-size:0.78rem;">Avatar Style & Body Model:
        <select id="ccAvatarModel" style="margin-top:3px;">
          <option value="stylized">Stylized Animated Sim (Expressive)</option>
        </select>
      </label>
      <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
        <label style="font-size:0.74rem;">Skin Tone
          <input type="color" id="ccSkinColor" value="#f1c27d" style="height:34px; width:100%;" />
        </label>
        <label style="font-size:0.74rem;">Hair Color
          <input type="color" id="ccHairColor" value="#3b2314" style="height:34px; width:100%;" />
        </label>
        <label style="font-size:0.74rem;">Starter Outfit
          <input type="color" id="ccOutfitColor" value="#ec4899" style="height:34px; width:100%;" />
        </label>
      </div>
    </div>
    <button class="btn btn-gold" style="width:100%; padding:10px;" onclick="finishCharacterCreation(false)">Save Sim & Continue ➔</button>
  </div>
</div>
"""

if "charCreatorModal" not in html and '<div class="modal-backdrop" id="petAdoptionModal">' in html:
    html = html.replace('<div class="modal-backdrop" id="petAdoptionModal">', char_creator_modal + '\n<div class="modal-backdrop" id="petAdoptionModal">', 1)

# 3. Inject master runtime upgrade before </body>:
#    - ACESFilmicToneMapping + studio reflection map + glossy clearcoat car shaders
#    - Dual realistic .glb & stylized animated Sim builder + Character Creator flow
#    - 1-time free starter pet swap button in Pet Drawer
#    - Separate Coffee Table (Cards + Sexy Dice -> launches spicydice) vs Side Game Board Rack
#    - Dedicated ✥ Quick Chat move handle (prevents mobile text selection)
#    - Safe Engine3D board launcher & canvas resize fix
master_upgrade = """
<script>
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
</script>
"""

if "installQuickChatMoveHandle" not in html:
    html = html.replace("</body>", master_upgrade + "\n</body>", 1)

index_path.write_text(html, encoding="utf-8")
print("Successfully applied all upgrades & game fixes to index.html!")






