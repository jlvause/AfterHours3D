#!/usr/bin/env python3
"""
AfterHours3D Asset Organizer, Converter, Deduplicator & Thumbnail Generator
---------------------------------------------------------------------------
1. Backs up the project outside the workspace (full if disk space allows,
   otherwise usable files skipping huge raw incompatible files like .uasset/.exr).
2. Creates the exact lowercase_with_underscores directory layout.
3. Detects Blender CLI and converts .gltf / .fbx / .obj / mesh .blend files
   (when no matching .glb exists in the same pack) into self-contained .glb
   models with packed textures scaled to max 1024px JPEG.
4. Deduplicates identical models and textures via SHA-256 hashes.
5. Resizes images > 1024px down to 1K (preserving PNG alpha for decals/cutouts
   in textures/props/ and saving solid PBR maps as JPEG quality 85).
6. Skips unusable raw files (.exr, .usdc, .mtlx, .tres, .uasset, .umap, etc.,
   _Displacement, _AmbientOcclusion, _NormalDX, _Scatter, and circular HDRI
   preview thumbnails).
7. Renders a 256x256 .jpg thumbnail into images_2d/thumbs/ for every sorted .glb.
8. Deletes leftover incompatible/duplicate source files and empty folders, and
   writes a complete summary to asset_map.json.
"""

from __future__ import annotations

import argparse
import collections
import datetime
import glob
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path
from typing import Any

try:
    from PIL import Image
except ImportError:
    print("[ERROR] Pillow (PIL) is required. Install with: pip install Pillow")
    sys.exit(1)

# ---------------------------------------------------------------------------
# Constants & Exact Target Directories
# ---------------------------------------------------------------------------

SCRIPT_DIR = Path(__file__).resolve().parent
MODEL_SUBDIRS = [
    "models/vehicles",
    "models/avatar",
    "models/skins",
    "models/clothing_accessories",
    "models/pets",
    "models/pet_skins",
    "models/pet_accessories",
    "models/house",
    "models/household_items",
    "models/buildings",
    "models/trees",
    "models/props",
    "models/custom",
]

TEXTURE_SUBDIRS = [
    "textures/terrain/leaves",
    "textures/terrain/snow",
    "textures/terrain/night",
    "textures/terrain/gravel",
    "textures/terrain/forest",
    "textures/terrain/mud",
    "textures/terrain/rocky",
    "textures/terrain/sand",
    "textures/roads/road",
    "textures/roads/road_brick",
    "textures/roads/road_leaves",
    "textures/buildings",
    "textures/sky/day",
    "textures/sky/night",
    "textures/skins",
    "textures/clothing_accessories",
    "textures/pets",
    "textures/house",
    "textures/household_items",
    "textures/props",
]

OTHER_SUBDIRS = [
    "images_2d/thumbs",
]

ALL_TARGET_DIRS = MODEL_SUBDIRS + TEXTURE_SUBDIRS + OTHER_SUBDIRS

# Protected workspace files & folders that must NEVER be deleted or moved
PROTECTED_ROOT_FILES = {
    "index.html",
    "manifest.json",
    "sw.js",
    "three.min.js",
    "convert_to_3d.ipynb",
    "openrouter key.txt",
    "organize_afterhours.py",
    "run_organizer.bat",
    "asset_map.json",
}

PROTECTED_REL_PREFIXES = (
    "cards/",
    "images_2d/path_of_sparks/",
    "images_2d/shared/",
)

# Extensions classified as raw/incompatible & unusable for WebGL/Three.js
SKIP_EXTENSIONS = {
    ".exr",
    ".usdc",
    ".usd",
    ".usda",
    ".mtlx",
    ".tres",
    ".uasset",
    ".umap",
    ".uproject",
    ".ush",
    ".dmp",
    ".runtime-xml",
    ".ini",
    ".log",
    ".url",
    ".hdr",
    ".in",
    ".list",
    ".pth",
    ".gif",
    ".svg",
    ".html",
    ".txt",
}

# Material-only or scene-only .blend files we should not export as single GLBs
SKIP_BLEND_STEMS = {
    "asphalt_02_4k",
    "asphalt_pit_lane_4k",
    "asphaltdamageset002_2k-jpg",
    "blue_metal_plate_4k",
}

LARGE_SCENE_SIZE_MB = 200.0  # Skip converting huge full-scene .blend files (>200MB)

SKIP_NAME_PATTERNS = (
    "_displacement",
    "_disp_",
    "_disp.",
    "_ambientocclusion",
    "_ao_",
    "_ao.",
    "_normaldx",
    "_nor_dx",
    "_scatter",
)

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tga"}
MODEL_EXTENSIONS = {".glb", ".gltf", ".fbx", ".obj", ".blend"}
MAX_TEX_DIM = 1024
JPEG_QUALITY = 85
THUMB_SIZE = 256

# Canonical Facade017 filenames required inside textures/buildings/
BUILDING_CANONICAL_MAP = {
    "facade017_2k-jpg_color": "color.jpg",
    "facade017_2k-jpg_normalgl": "normal.jpg",
    "facade017_2k-jpg_roughness": "roughness.jpg",
    "facade017_2k-jpg_emission": "emission.jpg",
}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def norm_rel(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def is_protected(rel_posix: str) -> bool:
    rl = rel_posix.lower()
    if "/" not in rl and rl in PROTECTED_ROOT_FILES:
        return True
    return any(rl.startswith(pref) for pref in PROTECTED_REL_PREFIXES)


def slugify(name: str) -> str:
    """Convert any filename stem to clean lowercase_with_underscores."""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii")
    s = s.lower()
    s = re.sub(r"[\s\-\.\[\]\(\),;:'\"!@#$%^&*+=<>?/\\|~`{}]+", "_", s)
    s = re.sub(r"_+", "_", s).strip("_")
    return s or "asset"


def sha256_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def dir_size_bytes(path: Path) -> int:
    total = 0
    for dp, _, fn in os.walk(path):
        for f in fn:
            try:
                total += os.path.getsize(os.path.join(dp, f))
            except OSError:
                pass
    return total


def format_mb(num_bytes: int) -> str:
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def format_gb(num_bytes: int) -> str:
    return f"{num_bytes / (1024 ** 3):.2f} GB"


def unique_dest_path(target_dir: Path, stem: str, ext: str, used_paths: set[str]) -> Path:
    base = slugify(stem)
    candidate = target_dir / f"{base}{ext}"
    idx = 2
    while candidate.as_posix().lower() in used_paths or candidate.exists():
        candidate = target_dir / f"{base}_{idx}{ext}"
        idx += 1
    used_paths.add(candidate.as_posix().lower())
    return candidate


def detect_blender() -> str | None:
    found = shutil.which("blender")
    if found:
        return found
    candidates: list[Path] = []
    for pattern in (
        r"C:\Program Files\Blender Foundation\Blender *\blender.exe",
        r"C:\Program Files (x86)\Steam\steamapps\common\Blender\blender.exe",
        r"C:\ProgramData\chocolatey\bin\blender.exe",
    ):
        for match in glob.glob(pattern):
            p = Path(match)
            if p.is_file():
                candidates.append(p)
    if not candidates:
        return None
    # Pick highest version number by natural sort on path
    def ver_key(p: Path) -> tuple[int, ...]:
        nums = [int(x) for x in re.findall(r"\d+", p.parent.name)]
        return tuple(nums) if nums else (0,)
    candidates.sort(key=ver_key, reverse=True)
    return str(candidates[0])


def should_skip_texture(path: Path, rel_posix: str) -> str | None:
    """Return a skip reason string if texture should be skipped, else None."""
    name_l = path.name.lower()
    rel_l = rel_posix.lower()

    # Unreal DirectX normal maps folder
    if "/unreal-normals/" in rel_l or "/normals unreal/" in rel_l:
        return "normal_dx_folder"
    # Pack preview screenshots / Kenney previews
    if "/previews/" in rel_l:
        return "pack_preview"
    if re.match(r"^(preview|sample|overview)(?:[_\-\s]?\d*)?\.(jpg|jpeg|png)$", name_l):
        return "pack_preview"
    # Skip tilesheet combined atlas previews & legacy duplicates in kenney_road-textures
    if "/tilesheet/" in rel_l:
        return "tilesheet_preview"
    if "kenney_road-textures/legacy/" in rel_l:
        return "legacy_duplicate"
    # Skip AI 2D image-to-3D reference renders sitting loose in Models/
    if rel_l.startswith("models/app textures/models/") and name_l.startswith("a_single_"):
        return "ai_reference_image"
    if rel_l.startswith("models/app textures/models/") and re.match(r"^(image_[0-9a-f\-_]+|\d+_\d+x\d+|\d+_\d+_\d+x\d+)\.(jpg|jpeg|png)$", name_l):
        return "ai_reference_image"
    # Skip unusable map suffixes
    for pat in SKIP_NAME_PATTERNS:
        if pat in name_l:
            return f"unusable_map_{pat.strip('_.')}"
    # Skip circular HDRI preview thumbnails (square-ish images named hdri/thumb/preview or with circular transparent corners)
    if ("hdri" in name_l or "sky" in name_l or "env" in name_l) and ("preview" in name_l or "thumb" in name_l):
        return "circular_hdri_thumbnail"
    if "hdri" in name_l and "tonemapped" not in name_l:
        try:
            with Image.open(path) as im:
                w, h = im.size
                if w > 0 and h > 0 and 0.85 <= (w / h) <= 1.15:
                    if is_circular_thumbnail(im):
                        return "circular_hdri_thumbnail"
        except Exception:
            pass
    return None


def is_circular_thumbnail(im: Image.Image) -> bool:
    """Detect circular preview thumbnails (transparent or pure-black corners, opaque center)."""
    try:
        small = im.convert("RGBA").resize((32, 32), Image.Resampling.BILINEAR)
        px = small.load()
        corners = [px[1, 1], px[30, 1], px[1, 30], px[30, 30]]
        center = px[16, 16]
        if center[3] < 200:
            return False
        if all(c[3] < 32 for c in corners):
            return True
        if all(c[0] < 10 and c[1] < 10 and c[2] < 10 for c in corners) and sum(center[:3]) > 90:
            return True
    except Exception:
        pass
    return False


def has_real_alpha(im: Image.Image) -> bool:
    if im.mode in ("RGBA", "LA"):
        alpha = im.getchannel("A")
        mn, _ = alpha.getextrema()
        return mn < 250
    if im.mode == "P" and "transparency" in im.info:
        rgba = im.convert("RGBA")
        mn, _ = rgba.getchannel("A").getextrema()
        return mn < 250
    return False


# ---------------------------------------------------------------------------
# Categorization
# ---------------------------------------------------------------------------

def categorize_model(stem: str, rel_posix: str) -> str:
    s = slugify(stem)
    rl = rel_posix.lower()
    tokens = set(s.split("_"))

    def has_any(*words: str) -> bool:
        for w in words:
            if w in tokens or w in s:
                return True
        return False

    # Priority order matters (specific before generic!)
    if "pet_skin" in s:
        return "models/pet_skins"
    if has_any("collar", "leash", "pet_bed", "kennel"):
        return "models/pet_accessories"
    if "universal_base_characters" in rl or "universal base characters" in rl:
        if has_any("hair", "eyebrow", "beard", "mustache", "bangs", "ponytail", "bun", "braid", "mohawk", "bob", "afro"):
            return "models/clothing_accessories"
        return "models/avatar"
    if has_any("car", "truck", "van", "bus", "suv", "police", "taxi", "ambulance", "firetruck",
               "wagon", "train", "locomotive", "ship", "boat", "yacht", "galleon", "pirate_ship",
               "jet", "plane", "biplane", "heli", "rocket", "wheel", "bike", "sedan", "coupe",
               "pickup", "submarine", "cart_vehicle", "tractor", "scooter"):
        # Avoid matching "cartoon" / "carpet" / "cargo" false positives when not vehicle
        if not (s.startswith("carpet") or s.startswith("cartoon")):
            return "models/vehicles"
    if has_any("skin"):
        return "models/skins"
    if has_any("character", "superhero", "fullbody", "female", "male", "human", "mannequin",
               "robot", "alien", "zombie", "undead", "reaper", "monster", "scarecrow",
               "enemy", "slime", "npc", "pirate_char", "cyclop", "trilobite", "quadshell",
               "eyedrone", "scolitex", "oculichrysalis"):
        return "models/avatar"
    if has_any("dog", "cat", "fish", "bird", "horse", "bunny", "rabbit", "dragon", "pet",
               "frog", "crab", "wolf", "bear", "deer", "owl", "duck", "chicken", "fox"):
        return "models/pets"
    if has_any("hair", "eyebrow", "hat", "helmet", "cap", "glasses", "mask", "shoe", "boot",
               "shirt", "pants", "dress", "jacket", "coat", "backpack", "belt", "ring", "crown",
               "cape", "armor", "shield", "glove", "scarf"):
        return "models/clothing_accessories"
    if has_any("tree", "pine", "fir", "oak", "palm", "birch", "bush", "hedge", "grass", "fern",
               "plant", "flower", "leaf", "leaves", "moss", "stump", "stick", "branch", "root",
               "trunk", "mushroom", "vine", "foliage", "ivy", "log_"):
        return "models/trees"
    if has_any("chair", "table", "desk", "bed", "sofa", "couch", "shelf", "cabinet", "dresser",
               "lamp", "candle", "mirror", "rug", "curtain", "blind", "clock", "fridge", "stove",
               "sink", "toilet", "tub", "pitcher", "cup", "mug", "bowl", "plate", "bottle",
               "book", "vase", "pillow", "blanket", "pot", "pan", "stool", "bench_interior",
               "chest_of_drawers", "nightstand", "bedside", "chandelier", "lantern_interior"):
        return "models/household_items"
    if has_any("mansion", "cottage", "cabin", "villa", "apartment", "condo", "bedroom",
               "bathroom", "kitchen", "porch", "fireplace", "chimney", "balcony", "doorframe",
               "shutter", "house", "home"):
        if not has_any("fantasy_house", "abandoned_house", "floating_house", "warehouse"):
            return "models/house"
    if has_any("building", "tower", "castle", "church", "temple", "shrine", "tavern", "shop",
               "store", "market", "factory", "warehouse", "garage", "barn", "watermill", "mill",
               "lighthouse", "dock", "pier", "bridge", "column", "pillar", "facade", "wall",
               "arch", "cornice", "brick", "trim", "corner", "inset", "plaza", "street", "road",
               "sidewalk", "railroad", "track", "platform", "mine", "roof", "floor", "ceiling",
               "stair", "door", "window", "fence", "gate", "balustrade", "gutter", "pipe_wall",
               "medieval_architecture", "fantasy_house", "abandoned_house", "floating_house",
               "fantasy_tower", "low_poly", "awning", "chimney", "overhang", "railing", "corridor",
               "hallway", "tunnel", "panel_wall", "platform", "ramp", "cliff"):
        return "models/buildings"
    if has_any("prop", "barrel", "crate", "box", "chest", "treasure", "cannon", "weapon", "gun",
               "knife", "sword", "pistol", "rifle", "revolver", "sniper", "ammo", "banner", "flag",
               "sign", "signpost", "lantern", "light", "bench", "dumpster", "barrier", "cone",
               "hydrant", "trash", "bin", "pole", "pipe", "wire", "cable", "fan", "computer",
               "terminal", "console", "screen", "atm", "dice", "crystal", "potion", "scroll",
               "skull", "coin", "gem", "energy", "gerobak", "decal", "asteroid", "planet",
               "saturno", "rock", "stone", "boulder", "pallet", "antenna", "beacon", "battery",
               "cable", "vent", "generator", "monitor", "keypad", "ladder", "scaffolding",
               "streetlight", "traffic", "mailbox", "bollard", "buoy", "anchor", "mast",
               "sail", "oar", "rope", "sack", "wagon_prop", "anvil", "forge", "well", "cart"):
        return "models/props"
    # Hash-named or unrecognized custom GLBs
    if re.match(r"^[0-9a-f]{16,}$", s) or re.match(r"^\d+$", s) or "pixellabs_glb_" in s:
        return "models/custom"
    # Pack-based fallback
    if "kenney_city-kit-suburban" in rl:
        return "models/house"
    if any(k in rl for k in ("downtown city", "medieval village", "kenney_castle", "kenney_retro-urban", "kenney_city-kit-roads", "kenney_train-kit")):
        return "models/buildings"
    if any(k in rl for k in ("modular scifi", "sci-fi essentials", "kenney_pirate")):
        return "models/props"
    return "models/custom"


def categorize_texture(stem: str, rel_posix: str) -> str:
    s = slugify(stem)
    rl = rel_posix.lower()

    def has_any(*words: str) -> bool:
        return any(w in s for w in words)

    # Sky HDRIs / tonemapped environment maps
    if "/sky/night/" in rl or (has_any("night") and has_any("sky", "hdri", "env", "star", "moon")):
        return "textures/sky/night"
    if "/sky/day/" in rl or (has_any("day", "puresky", "sunrise", "sunset", "evening_road") and has_any("sky", "hdri", "env", "puresky")):
        return "textures/sky/day"
    if "daysky" in s or "dayenvironment" in s:
        return "textures/sky/day"
    if "nightsky" in s or "nightenvironment" in s:
        return "textures/sky/night"

    # Explicit Terrain subfolders
    if has_any("leafset", "forest_leaves", "leaves"):
        return "textures/terrain/leaves"
    if has_any("snow", "frost", "glacier"):
        return "textures/terrain/snow"
    if has_any("terrain_night", "dark_ground"):
        return "textures/terrain/night"
    if has_any("gravel", "pebble", "cobble"):
        return "textures/terrain/gravel"
    if has_any("forest_ground", "pine_cover", "moss", "fern", "grass", "bark", "trunk",
               "branch", "twig", "root", "dead_tree", "pine_", "fir_", "vineleaf"):
        return "textures/terrain/forest"
    if has_any("mud", "dirt", "soil"):
        return "textures/terrain/mud"
    if has_any("rocky", "rock_moss", "cliff", "ruins", "montaigle", "terrain004", "rock_ground", "rocks_ground"):
        return "textures/terrain/rocky"
    if has_any("sand", "beach", "desert"):
        return "textures/terrain/sand"

    # Explicit Roads subfolders
    if has_any("road_leaves", "leaf_road"):
        return "textures/roads/road_leaves"
    if has_any("red_brick_floor", "brick_road", "pavingstones"):
        return "textures/roads/road_brick"
    if has_any("asphalt", "road", "roadtile", "roadlines", "pit_lane", "street_decal",
               "manhole", "sidewalk", "painted_concrete"):
        return "textures/roads/road"

    # Characters / skins / clothing / pets
    if has_any("superhero_female", "superhero_male", "eye_brown", "eye_normal", "skin"):
        return "textures/skins"
    if has_any("hair_", "fabric", "cloth", "leather", "denim"):
        return "textures/clothing_accessories"
    if has_any("pet_", "fur_", "feather"):
        return "textures/pets"

    # Buildings (includes Facade017 canonical set & MegaKit architecture maps)
    if "/1/buildings/" in rl or has_any(
        "facade", "brick", "concrete", "roof", "plaster", "ornament", "metalconcrete",
        "redbrick", "rocktrim", "roundtiles", "unevenbrick", "lit_interior", "dark_interior",
        "cornerdamage", "trim_base", "trim_normal", "trim_orm", "trim_rough", "wall_",
        "door_", "window_", "building",
    ):
        return "textures/buildings"
    if "kenney_retro-textures-fantasy" in rl:
        if has_any("ground_dirt"):
            return "textures/terrain/mud"
        if has_any("ground_grass"):
            return "textures/terrain/forest"
        if has_any("ground_sand"):
            return "textures/terrain/sand"
        return "textures/buildings"

    # House interior surfaces
    if has_any("marble", "wood0", "wood_", "tiles0", "tiles_", "floor_", "curtain", "blind", "carpet", "wallpaper"):
        return "textures/house"

    # Household items
    if has_any("ceramic", "porcelain", "furniture"):
        return "textures/household_items"

    # Props / decals / cutouts / misc atlases
    return "textures/props"


def get_pack_key(rel_posix: str) -> str:
    parts = rel_posix.split("/")
    if len(parts) >= 3 and parts[0].lower() == "models" and parts[1].lower() == "app textures":
        return parts[2]
    return parts[0]


# ---------------------------------------------------------------------------
# Phase 1: Backup Outside Workspace
# ---------------------------------------------------------------------------

def perform_backup(root: Path, dry_run: bool = False) -> tuple[str | None, str]:
    parent = root.parent
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_dir = parent / f"{root.name}_Backup_{ts}"

    total_bytes = 0
    usable_bytes = 0
    all_files: list[tuple[Path, str, int, bool]] = []

    for dp, _, fn in os.walk(root):
        for f in fn:
            p = Path(dp) / f
            rel = norm_rel(p, root)
            try:
                sz = p.stat().st_size
            except OSError:
                continue
            ext = p.suffix.lower()
            is_skip_ext = (ext in SKIP_EXTENSIONS) and not is_protected(rel)
            if "/1 unreal/" in rel.lower():
                is_skip_ext = True
            total_bytes += sz
            if not is_skip_ext:
                usable_bytes += sz
            all_files.append((p, rel, sz, is_skip_ext))

    free_bytes = shutil.disk_usage(str(parent)).free
    headroom = int(1.5 * 1024 ** 3)  # keep at least 1.5 GB free

    if free_bytes >= total_bytes + headroom:
        mode = "full"
        files_to_copy = [(p, rel, sz) for p, rel, sz, _ in all_files]
        skipped_backup: list[str] = []
        est_bytes = total_bytes
    elif free_bytes >= usable_bytes + headroom:
        mode = "usable_only"
        files_to_copy = [(p, rel, sz) for p, rel, sz, skip in all_files if not skip]
        skipped_backup = [rel for _, rel, _, skip in all_files if skip]
        est_bytes = usable_bytes
    else:
        raise RuntimeError(
            f"Not enough disk space on {parent.drive} for backup! "
            f"Free: {format_gb(free_bytes)}, Full project: {format_gb(total_bytes)}, "
            f"Usable files: {format_gb(usable_bytes)}."
        )

    print(
        f"[BACKUP] Mode: {mode} | Files: {len(files_to_copy)} | Est size: {format_gb(est_bytes)} "
        f"| Free disk: {format_gb(free_bytes)} -> {backup_dir}"
    )
    if dry_run:
        return str(backup_dir), mode

    backup_dir.mkdir(parents=True, exist_ok=True)
    copied = 0
    for idx, (src, rel, _sz) in enumerate(files_to_copy, 1):
        dst = backup_dir / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        copied += 1
        if idx % 1000 == 0 or idx == len(files_to_copy):
            print(f"[BACKUP]   Copied {idx}/{len(files_to_copy)} files...")

    if skipped_backup:
        skip_log = backup_dir / "backup_skipped_incompatible.txt"
        skip_log.write_text("\n".join(sorted(skipped_backup)), encoding="utf-8")

    print(f"[BACKUP] Done! Verified {copied} files backed up ({len(skipped_backup)} incompatible raw files skipped).")
    return str(backup_dir), mode


# ---------------------------------------------------------------------------
# Phase 2: Blender Conversion Script Runner
# ---------------------------------------------------------------------------

BLENDER_CONVERT_CODE = r'''
import bpy
import json
import os
import sys

argv = sys.argv
job_path = argv[argv.index("--") + 1]
with open(job_path, "r", encoding="utf-8") as f:
    job = json.load(f)

tasks = job["tasks"]
max_dim = job.get("max_dim", 1024)
jpeg_q = job.get("jpeg_quality", 85)
results = []

def optimize_and_pack_images():
    for img in bpy.data.images:
        if img.type != 'IMAGE':
            continue
        try:
            w, h = img.size[0], img.size[1]
            if w <= 0 or h <= 0:
                continue
            if max(w, h) > max_dim:
                s = max_dim / float(max(w, h))
                nw = max(1, int(round(w * s)))
                nh = max(1, int(round(h * s)))
                img.scale(nw, nh)
            if not img.packed_file:
                try:
                    img.pack()
                except Exception:
                    pass
        except Exception:
            pass

for item in tasks:
    src = item["src"]
    dst = item["dst"]
    ext = os.path.splitext(src)[1].lower()
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    try:
        if ext == ".blend":
            bpy.ops.wm.open_mainfile(filepath=src)
        else:
            bpy.ops.wm.read_factory_settings(use_empty=True)
            if ext in (".gltf", ".glb"):
                bpy.ops.import_scene.gltf(filepath=src)
            elif ext == ".fbx":
                bpy.ops.import_scene.fbx(filepath=src)
            elif ext == ".obj":
                bpy.ops.wm.obj_import(filepath=src)
            else:
                raise RuntimeError(f"Unsupported extension: {ext}")

        mesh_objs = [o for o in bpy.data.objects if o.type == 'MESH']
        if not mesh_objs:
            results.append({"src": src, "dst": dst, "ok": False, "error": "no_mesh_objects"})
            continue

        optimize_and_pack_images()

        export_kwargs = dict(
            filepath=dst,
            export_format='GLB',
            export_image_format='JPEG',
            export_jpeg_quality=jpeg_q,
            export_yup=True,
        )
        bpy.ops.export_scene.gltf(**export_kwargs)
        ok = os.path.isfile(dst) and os.path.getsize(dst) > 0
        results.append({
            "src": src,
            "dst": dst,
            "ok": ok,
            "size": os.path.getsize(dst) if ok else 0,
            "error": None if ok else "empty_output",
        })
    except Exception as e:
        results.append({"src": src, "dst": dst, "ok": False, "error": str(e)})

out_path = job["result_path"]
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(results, f)
'''

BLENDER_THUMB_CODE = r'''
import bpy
import json
import math
import os
import sys
from mathutils import Vector

argv = sys.argv
job_path = argv[argv.index("--") + 1]
with open(job_path, "r", encoding="utf-8") as f:
    job = json.load(f)

tasks = job["tasks"]
thumb_size = job.get("thumb_size", 256)
results = []

for item in tasks:
    src = item["src"]
    dst = item["dst"]
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=src)
        sc = bpy.context.scene

        pts = []
        for obj in bpy.data.objects:
            if obj.type == 'MESH' and len(obj.data.vertices) > 0:
                for c in obj.bound_box:
                    pts.append(obj.matrix_world @ Vector(c))

        if not pts:
            results.append({"src": src, "dst": dst, "ok": False, "error": "no_mesh_geometry"})
            continue

        mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        center = (mn + mx) * 0.5
        size = mx - mn
        radius = max(size.length * 0.5, 0.01)

        cam_data = bpy.data.cameras.new("ThumbCam")
        cam_data.lens = 50.0
        cam_data.clip_start = max(0.001, radius * 0.005)
        cam_data.clip_end = max(1000.0, radius * 30.0)
        cam = bpy.data.objects.new("ThumbCam", cam_data)
        sc.collection.objects.link(cam)
        sc.camera = cam

        elev = math.radians(24.0)
        azim = math.radians(40.0)
        view_dir = Vector((
            math.cos(elev) * math.sin(azim),
            -math.cos(elev) * math.cos(azim),
            math.sin(elev),
        ))
        # Estimate distance from projected extents onto camera right/up axes
        up_world = Vector((0.0, 0.0, 1.0))
        right = up_world.cross(view_dir).normalized()
        up = view_dir.cross(right).normalized()
        max_proj = 0.01
        for p in pts:
            d = p - center
            max_proj = max(max_proj, abs(d.dot(right)), abs(d.dot(up)))
        half_fov = math.atan(cam_data.sensor_width / (2.0 * cam_data.lens))
        # Account for depth extent closer to camera
        depth_extent = max(abs((p - center).dot(view_dir)) for p in pts)
        dist = (max_proj / max(math.tan(half_fov), 0.1)) * 1.28 + depth_extent * 0.85

        cam.location = center + view_dir * dist
        cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()

        sc.render.engine = 'BLENDER_WORKBENCH'
        sc.display.shading.light = 'STUDIO'
        sc.display.shading.color_type = 'TEXTURE'
        sc.display.shading.background_type = 'VIEWPORT'
        sc.display.shading.background_color = (0.09, 0.07, 0.12)
        sc.view_settings.view_transform = 'Standard'
        sc.view_settings.exposure = 0.35
        sc.render.resolution_x = thumb_size
        sc.render.resolution_y = thumb_size
        sc.render.resolution_percentage = 100
        sc.render.image_settings.file_format = 'JPEG'
        sc.render.image_settings.quality = 85
        sc.render.filepath = dst

        bpy.ops.render.render(write_still=True)
        ok = os.path.isfile(dst) and os.path.getsize(dst) > 0
        results.append({
            "src": src,
            "dst": dst,
            "ok": ok,
            "size": os.path.getsize(dst) if ok else 0,
            "error": None if ok else "empty_thumb",
        })
    except Exception as e:
        results.append({"src": src, "dst": dst, "ok": False, "error": str(e)})

out_path = job["result_path"]
with open(out_path, "w", encoding="utf-8") as f:
    json.dump(results, f)
'''


def run_blender_batch(
    blender_exe: str,
    script_code: str,
    tasks: list[dict[str, Any]],
    extra_cfg: dict[str, Any],
    chunk_size: int = 120,
    label: str = "BLENDER",
) -> list[dict[str, Any]]:
    if not tasks:
        return []
    all_results: list[dict[str, Any]] = []
    with tempfile.TemporaryDirectory(prefix="afterhours_blender_") as tmpdir:
        script_path = Path(tmpdir) / "worker.py"
        script_path.write_text(script_code, encoding="utf-8")

        for start in range(0, len(tasks), chunk_size):
            chunk = tasks[start : start + chunk_size]
            end = start + len(chunk)
            print(f"[{label}] Chunk {start + 1}-{end} of {len(tasks)}...")
            job_path = Path(tmpdir) / f"job_{start}.json"
            result_path = Path(tmpdir) / f"res_{start}.json"
            payload = {"tasks": chunk, "result_path": str(result_path), **extra_cfg}
            job_path.write_text(json.dumps(payload), encoding="utf-8")

            cmd = [
                blender_exe,
                "--background",
                "--python",
                str(script_path),
                "--",
                str(job_path),
            ]
            proc = subprocess.run(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
            )
            if result_path.is_file():
                all_results.extend(json.loads(result_path.read_text(encoding="utf-8")))
            else:
                print(f"[{label}] WARNING: chunk {start + 1}-{end} produced no result file (exit {proc.returncode}).")
                tail = "\n".join(proc.stdout.splitlines()[-15:])
                if tail:
                    print(tail)
                for item in chunk:
                    all_results.append({
                        "src": item["src"],
                        "dst": item["dst"],
                        "ok": False,
                        "error": f"blender_chunk_failed_exit_{proc.returncode}",
                    })
    return all_results


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------

BLENDER_COMPRESS_CODE = r'''
import bpy
import json
import os
import sys

argv = sys.argv
job_path = argv[argv.index("--") + 1]
with open(job_path, "r", encoding="utf-8") as f:
    job = json.load(f)

tasks = job["tasks"]
max_dim = job.get("max_dim", 512)
jpeg_q = job.get("jpeg_quality", 75)
draco_level = job.get("draco_level", 6)
results = []

def scale_images():
    for img in bpy.data.images:
        if img.type != 'IMAGE':
            continue
        try:
            w, h = img.size[0], img.size[1]
            if w <= 0 or h <= 0:
                continue
            if max(w, h) > max_dim:
                s = max_dim / float(max(w, h))
                nw = max(1, int(round(w * s)))
                nh = max(1, int(round(h * s)))
                img.scale(nw, nh)
            if not img.packed_file:
                try:
                    img.pack()
                except Exception:
                    pass
        except Exception:
            pass

for item in tasks:
    src = item["src"]
    dst = item["dst"]
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=src)
        mesh_objs = [o for o in bpy.data.objects if o.type == 'MESH']
        if not mesh_objs:
            results.append({"src": src, "dst": dst, "ok": False, "error": "no_mesh_objects"})
            continue

        scale_images()

        bpy.ops.export_scene.gltf(
            filepath=dst,
            export_format='GLB',
            export_image_format='JPEG',
            export_jpeg_quality=jpeg_q,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=draco_level,
            export_yup=True,
        )
        ok = os.path.isfile(dst) and os.path.getsize(dst) > 0
        results.append({
            "src": src,
            "dst": dst,
            "ok": ok,
            "size": os.path.getsize(dst) if ok else 0,
            "error": None if ok else "empty_output",
        })
    except Exception as e:
        results.append({"src": src, "dst": dst, "ok": False, "error": str(e)})

with open(job["result_path"], "w", encoding="utf-8") as f:
    json.dump(results, f)
'''


def run_compress_pass(root: Path, blender_exe: str | None, chunk_size: int = 100) -> int:
    """Compress sorted GLBs with Draco + 512px JPEG, convert textures to WebP, and thumbs to 128x128 WebP."""
    print("=== AfterHours3D Asset Compression Pass ===")
    before_bytes = dir_size_bytes(root)
    print(f"Size before compression: {format_gb(before_bytes)}")
    errors: list[dict[str, str]] = []

    # 1. Convert standalone textures in textures/ to WebP
    print("[TEX->WEBP] Converting standalone textures to WebP...")
    hq_prefixes = ("textures/sky/", "textures/skins/", "textures/clothing_accessories/")
    tex_converted = 0
    tex_entries: list[dict[str, Any]] = []
    tex_root = root / "textures"
    all_tex_files = sorted(
        [p for p in tex_root.rglob("*") if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tga"}],
        key=lambda x: x.as_posix().lower(),
    )
    for src in all_tex_files:
        rel = norm_rel(src, root)
        rel_l = rel.lower()
        is_hq = any(rel_l.startswith(pref) for pref in hq_prefixes)
        max_dim = 1024 if is_hq else 512
        quality = 80 if is_hq else 75
        dst = src.with_suffix(".webp")
        cat = "/".join(rel.split("/")[:-1])
        try:
            with Image.open(src) as im:
                im.load()
                w, h = im.size
                if max(w, h) > max_dim:
                    s = max_dim / float(max(w, h))
                    w, h = max(1, int(round(w * s))), max(1, int(round(h * s)))
                    im = im.resize((w, h), Image.Resampling.LANCZOS)
                keep_alpha = has_real_alpha(im)
                if keep_alpha:
                    if im.mode != "RGBA":
                        im = im.convert("RGBA")
                elif im.mode != "RGB":
                    im = im.convert("RGB")
                tmp_dst = dst.with_suffix(".webp.tmp")
                im.save(tmp_dst, format="WEBP", quality=quality, method=4)
                tmp_dst.replace(dst)
            if src != dst and src.exists():
                src.unlink()
            tex_converted += 1
            tex_entries.append({
                "path": norm_rel(dst, root),
                "category": cat,
                "size_bytes": dst.stat().st_size,
                "sha256": sha256_file(dst),
                "dimensions": f"{w}x{h}",
                "format": "WEBP",
            })
        except Exception as e:
            errors.append({"stage": "tex_webp", "path": rel, "error": str(e)})
    print(f"[TEX->WEBP] Converted {tex_converted}/{len(all_tex_files)} textures to WebP.")

    # 2. Draco-compress all sorted .glb models + scale embedded textures to max 512px JPEG quality 75
    models_root = root / "models"
    glb_files = sorted(
        [p for p in models_root.rglob("*.glb") if p.is_file()],
        key=lambda x: x.as_posix().lower(),
    )
    draco_ok = 0
    draco_ok_paths: set[str] = set()
    if not blender_exe:
        print("[DRACO] ERROR: Blender CLI not found.")
        errors.append({"stage": "draco", "error": "blender_not_found"})
    else:
        print(f"[DRACO] Compressing {len(glb_files)} GLB models (level=6, embedded max 512px JPEG q75)...")
        stage_dir = root / "_staging_compress"
        stage_dir.mkdir(parents=True, exist_ok=True)
        tasks = []
        for idx, p in enumerate(glb_files):
            tasks.append({"src": str(p), "dst": str(stage_dir / f"{idx:04d}_{p.stem}.glb"), "orig": p})
        res_list = run_blender_batch(
            blender_exe,
            BLENDER_COMPRESS_CODE,
            [{"src": t["src"], "dst": t["dst"]} for t in tasks],
            {"max_dim": 512, "jpeg_quality": 75, "draco_level": 6},
            chunk_size=chunk_size,
            label="DRACO",
        )
        by_dst = {r["dst"]: r for r in res_list}
        for t in tasks:
            r = by_dst.get(t["dst"])
            dst_p = Path(t["dst"])
            if r and r.get("ok") and dst_p.is_file() and dst_p.stat().st_size > 0:
                shutil.move(str(dst_p), str(t["orig"]))
                draco_ok += 1
                draco_ok_paths.add(norm_rel(t["orig"], root))
            else:
                errors.append({"stage": "draco", "path": norm_rel(t["orig"], root), "error": r.get("error") if r else "missing_result"})
        shutil.rmtree(stage_dir, ignore_errors=True)
        print(f"[DRACO] Compressed {draco_ok}/{len(glb_files)} GLB models.")

    # 3. Convert existing thumbnails to 128x128 WebP (q70) and render any missing ones (e.g. new starter GLBs)
    thumbs_dir = root / "images_2d" / "thumbs"
    thumbs_dir.mkdir(parents=True, exist_ok=True)
    thumbs_converted = 0
    for tp in sorted(thumbs_dir.glob("*")):
        if not tp.is_file() or tp.suffix.lower() not in {".jpg", ".jpeg", ".png", ".webp"}:
            continue
        dst = tp.with_suffix(".webp")
        try:
            with Image.open(tp) as im:
                im.load()
                if im.size != (128, 128):
                    im = im.resize((128, 128), Image.Resampling.LANCZOS)
                if im.mode != "RGB":
                    im = im.convert("RGB")
                tmp_dst = dst.with_suffix(".webp.tmp")
                im.save(tmp_dst, format="WEBP", quality=70, method=4)
                tmp_dst.replace(dst)
            if tp != dst and tp.exists():
                tp.unlink()
            thumbs_converted += 1
        except Exception as e:
            errors.append({"stage": "thumb_webp", "path": norm_rel(tp, root), "error": str(e)})
    print(f"[THUMBS->WEBP] Converted {thumbs_converted} existing thumbnails to 128x128 WebP.")

    # Build thumb lookup map & render missing thumbnails for newly generated starter GLBs
    existing_map: dict[str, Any] = {}
    map_path = root / "asset_map.json"
    if map_path.is_file():
        try:
            existing_map = json.loads(map_path.read_text(encoding="utf-8"))
        except Exception:
            existing_map = {}

    prev_thumb_by_model: dict[str, str] = {}
    for m in existing_map.get("models", []):
        if m.get("path") and m.get("thumbnail"):
            prev_thumb_by_model[m["path"].lower()] = Path(m["thumbnail"]).with_suffix(".webp").as_posix()

    missing_thumb_tasks = []
    used_thumb_stems = {p.stem.lower() for p in thumbs_dir.glob("*.webp")}
    model_thumb_assign: dict[str, str] = {}
    with tempfile.TemporaryDirectory(prefix="afterhours_new_thumbs_") as tmpdir:
        for p in glb_files:
            rel = norm_rel(p, root)
            known = prev_thumb_by_model.get(rel.lower())
            if known and (root / known).is_file():
                model_thumb_assign[rel] = known
                continue
            direct = thumbs_dir / f"{p.stem}.webp"
            if direct.is_file() and rel.lower() in prev_thumb_by_model:
                model_thumb_assign[rel] = norm_rel(direct, root)
                continue
            stem = p.stem
            if stem.lower() in used_thumb_stems:
                stem = f"{p.parent.name}_{p.stem}"
            idx = 2
            base = stem
            while stem.lower() in used_thumb_stems:
                stem = f"{base}_{idx}"
                idx += 1
            used_thumb_stems.add(stem.lower())
            final_webp = thumbs_dir / f"{stem}.webp"
            tmp_jpg = Path(tmpdir) / f"{stem}.jpg"
            missing_thumb_tasks.append({"src": str(p), "dst": str(tmp_jpg), "final": final_webp, "rel": rel})

        if missing_thumb_tasks and blender_exe:
            print(f"[THUMBS] Rendering {len(missing_thumb_tasks)} new 128x128 WebP thumbnails...")
            res_list = run_blender_batch(
                blender_exe,
                BLENDER_THUMB_CODE,
                [{"src": t["src"], "dst": t["dst"]} for t in missing_thumb_tasks],
                {"thumb_size": 128},
                chunk_size=chunk_size,
                label="NEW_THUMBS",
            )
            by_dst = {r["dst"]: r for r in res_list}
            for t in missing_thumb_tasks:
                r = by_dst.get(t["dst"])
                if r and r.get("ok") and Path(t["dst"]).is_file():
                    with Image.open(t["dst"]) as im:
                        im = im.convert("RGB").resize((128, 128), Image.Resampling.LANCZOS)
                        im.save(t["final"], format="WEBP", quality=70, method=4)
                    model_thumb_assign[t["rel"]] = norm_rel(t["final"], root)
                else:
                    errors.append({"stage": "new_thumb", "path": t["rel"], "error": r.get("error") if r else "missing_result"})

    # 4. Rebuild updated asset_map.json
    model_entries = []
    for p in glb_files:
        rel = norm_rel(p, root)
        cat = "/".join(rel.split("/")[:-1])
        model_entries.append({
            "path": rel,
            "category": cat,
            "name": p.stem,
            "size_bytes": p.stat().st_size,
            "sha256": sha256_file(p),
            "draco": rel in draco_ok_paths,
            "thumbnail": model_thumb_assign.get(rel),
        })

    after_bytes = dir_size_bytes(root)
    saved_bytes = max(0, before_bytes - after_bytes)
    model_cat_counts = dict(sorted(collections.Counter(m["category"] for m in model_entries).items()))
    tex_cat_counts = dict(sorted(collections.Counter(t["category"] for t in tex_entries).items()))
    thumbs_total = len(list(thumbs_dir.glob("*.webp")))

    new_map = {
        "generated_at": existing_map.get("generated_at"),
        "compressed_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "workspace": str(root),
        "backup_path": existing_map.get("backup_path"),
        "backup_mode": existing_map.get("backup_mode"),
        "blender_path": blender_exe,
        "compression": {
            "glb_draco": True,
            "glb_draco_level": 6,
            "glb_max_tex": 512,
            "glb_jpeg_quality": 75,
            "tex_hq_folders": list(hq_prefixes),
            "tex_hq_max_dim": 1024,
            "tex_hq_webp_quality": 80,
            "tex_std_max_dim": 512,
            "tex_std_webp_quality": 75,
            "thumb_size": 128,
            "thumb_webp_quality": 70,
        },
        "stats": {
            "size_before_compression_human": format_gb(before_bytes),
            "size_after_human": format_gb(after_bytes),
            "space_saved_compression_human": format_gb(saved_bytes),
            "size_after_bytes": after_bytes,
            "models_total": len(model_entries),
            "models_draco_compressed": draco_ok,
            "models_by_category": model_cat_counts,
            "textures_total": len(tex_entries),
            "textures_by_category": tex_cat_counts,
            "thumbnails_total": thumbs_total,
            "error_count": len(errors),
        },
        "app_path_changes": existing_map.get("app_path_changes", {}),
        "errors": errors,
        "models": model_entries,
        "textures": tex_entries,
    }
    map_path.write_text(json.dumps(new_map, indent=2), encoding="utf-8")

    print("\n=== COMPRESSION SUMMARY ===")
    print(f"Size before: {format_gb(before_bytes)}")
    print(f"Size after:  {format_gb(after_bytes)}")
    print(f"Saved:       {format_gb(saved_bytes)}")
    print(f"GLBs Draco:  {draco_ok}/{len(glb_files)}")
    print(f"Textures:    {len(tex_entries)} WebP")
    print(f"Thumbnails:  {thumbs_total} WebP (128x128)")
    print(f"Errors:      {len(errors)}")
    print(f"Updated:     {map_path}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Organize, convert, deduplicate, and thumbnail AfterHours3D assets.")
    parser.add_argument("--dry-run", action="store_true", help="Plan actions without modifying workspace.")
    parser.add_argument("--compress-pass", action="store_true", help="Run Draco GLB, WebP texture, and 128x128 WebP thumbnail compression on sorted assets.")
    parser.add_argument("--backup-only", action="store_true", help="Only perform the external backup and exit.")
    parser.add_argument("--no-backup", action="store_true", help="Skip backup step (only if already backed up).")
    parser.add_argument("--recorded-backup-path", default=None, help="Existing backup path to record in asset_map.json when using --no-backup.")
    parser.add_argument("--recorded-backup-mode", default=None, help="Existing backup mode to record in asset_map.json when using --no-backup.")
    parser.add_argument("--skip-thumbs", action="store_true", help="Skip rendering 256x256 GLB thumbnails.")
    parser.add_argument("--thumb-chunk", type=int, default=120, help="Models per Blender thumbnail process.")
    parser.add_argument("--convert-chunk", type=int, default=100, help="Models per Blender conversion process.")
    args = parser.parse_args()

    root = SCRIPT_DIR
    print(f"=== AfterHours3D Asset Organizer ===")
    print(f"Workspace: {root}")
    before_bytes = dir_size_bytes(root)
    print(f"Current workspace size: {format_gb(before_bytes)}")

    blender_exe = detect_blender()
    print(f"Blender CLI: {blender_exe or 'NOT FOUND'}")

    if args.compress_pass:
        return run_compress_pass(root, blender_exe, chunk_size=args.convert_chunk)

    # 1. Backup outside workspace FIRST
    backup_path: str | None = args.recorded_backup_path
    backup_mode = args.recorded_backup_mode or "skipped_by_flag"
    if not args.no_backup:
        try:
            backup_path, backup_mode = perform_backup(root, dry_run=args.dry_run)
        except Exception as e:
            print(f"[FATAL] Backup failed: {e}")
            return 1
        if args.backup_only:
            return 0

    # 2. Ensure exact target directories exist
    print("[DIRS] Creating exact target directories...")
    if not args.dry_run:
        for d in ALL_TARGET_DIRS:
            (root / d).mkdir(parents=True, exist_ok=True)

    target_dir_set = {d.lower() for d in ALL_TARGET_DIRS}

    # 3. Inventory all source files (excluding protected files & already-sorted target files)
    source_models_by_pack: dict[str, dict[str, list[tuple[Path, str]]]] = collections.defaultdict(
        lambda: collections.defaultdict(list)
    )
    source_images: list[tuple[Path, str]] = []
    skipped_files: list[dict[str, str]] = []
    skipped_counts: collections.Counter[str] = collections.Counter()
    skipped_large_scenes: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []

    for dp, dn, fn in os.walk(root):
        dp_path = Path(dp)
        # Skip staging dir if leftover
        if "_staging_glb" in dp_path.parts:
            continue
        for f in fn:
            p = dp_path / f
            rel = norm_rel(p, root)
            if is_protected(rel):
                continue
            rel_parent = "/".join(rel.split("/")[:-1]).lower()
            # Keep files already neatly inside exact target folders on re-runs
            if rel_parent in target_dir_set:
                continue

            ext = p.suffix.lower()
            if "/1 unreal/" in rel.lower():
                skipped_counts["unreal_engine_folder"] += 1
                continue
            if ext in SKIP_EXTENSIONS:
                skipped_counts[f"ext_{ext}"] += 1
                if len(skipped_files) < 500:
                    skipped_files.append({"path": rel, "reason": f"skip_ext:{ext}"})
                continue

            if ext in MODEL_EXTENSIONS:
                pack = get_pack_key(rel)
                stem_l = p.stem.lower()
                if ext == ".blend":
                    if stem_l in SKIP_BLEND_STEMS:
                        skipped_counts["material_library_blend"] += 1
                        skipped_files.append({"path": rel, "reason": "material_library_blend"})
                        continue
                    try:
                        mb = p.stat().st_size / (1024 * 1024)
                    except OSError:
                        mb = 0.0
                    if mb >= LARGE_SCENE_SIZE_MB:
                        skipped_counts["large_scene_blend"] += 1
                        skipped_large_scenes.append({"path": rel, "size_mb": round(mb, 2)})
                        continue
                source_models_by_pack[pack][ext].append((p, rel))
            elif ext in IMAGE_EXTENSIONS:
                reason = should_skip_texture(p, rel)
                if reason:
                    skipped_counts[reason] += 1
                    if len(skipped_files) < 500:
                        skipped_files.append({"path": rel, "reason": reason})
                else:
                    source_images.append((p, rel))
            elif ext in (".bin", ".mtl"):
                # Companion files used during glTF/OBJ import; cleaned afterward
                skipped_counts[f"companion_{ext}"] += 1
            else:
                skipped_counts[f"other_{ext or 'noext'}"] += 1

    # 4. Select best model format per stem inside each pack: .glb > .gltf > .blend > .obj > .fbx
    existing_glbs: list[tuple[Path, str]] = []
    to_convert: list[tuple[Path, str]] = []
    deduped_format_count = 0

    for pack, by_ext in sorted(source_models_by_pack.items()):
        seen_stems: set[str] = set()
        for ext in (".glb", ".gltf", ".blend", ".obj", ".fbx"):
            for p, rel in sorted(by_ext.get(ext, []), key=lambda x: x[1].lower()):
                stem_key = slugify(p.stem)
                if ext == ".glb":
                    existing_glbs.append((p, rel))
                    seen_stems.add(stem_key)
                else:
                    if stem_key in seen_stems:
                        deduped_format_count += 1
                        continue
                    # Also handle matching stems ignoring trailing _hq / unity suffixes
                    to_convert.append((p, rel))
                    seen_stems.add(stem_key)

    print(
        f"[SCAN] Existing GLBs: {len(existing_glbs)} | To convert via Blender: {len(to_convert)} "
        f"| Redundant FBX/OBJ/etc. skipped: {deduped_format_count} | Candidate textures: {len(source_images)}"
    )

    if args.dry_run:
        print("[DRY-RUN] Skipping conversion, sorting, thumbnailing, and deletion.")
        return 0

    # 5. Convert non-GLB models into staging folder via Blender
    staging_dir = root / "_staging_glb"
    staging_dir.mkdir(parents=True, exist_ok=True)
    converted_entries: list[tuple[Path, str, str]] = []  # (glb_path, orig_rel, orig_ext)

    if to_convert:
        if not blender_exe:
            print("[ERROR] Blender CLI not found; cannot convert non-GLB models.")
            errors.append({"stage": "convert", "error": "blender_not_found"})
        else:
            conv_tasks = []
            for idx, (src, rel) in enumerate(to_convert):
                dst = staging_dir / f"{idx:04d}_{slugify(src.stem)}.glb"
                conv_tasks.append({"src": str(src), "dst": str(dst), "orig_rel": rel, "orig_ext": src.suffix.lower()})
            res_list = run_blender_batch(
                blender_exe,
                BLENDER_CONVERT_CODE,
                conv_tasks,
                {"max_dim": MAX_TEX_DIM, "jpeg_quality": JPEG_QUALITY},
                chunk_size=args.convert_chunk,
                label="CONVERT",
            )
            by_dst = {r["dst"]: r for r in res_list}
            for task in conv_tasks:
                r = by_dst.get(task["dst"])
                if r and r.get("ok"):
                    converted_entries.append((Path(task["dst"]), task["orig_rel"], task["orig_ext"]))
                else:
                    errors.append({
                        "stage": "convert",
                        "source": task["orig_rel"],
                        "error": r.get("error") if r else "missing_result",
                    })
            print(f"[CONVERT] Successfully converted {len(converted_entries)}/{len(to_convert)} models.")

    # 6. Deduplicate & sort ALL models (existing GLBs + converted GLBs) by SHA-256
    print("[MODELS] Deduplicating (SHA-256) and sorting into target folders...")
    model_hashes: set[str] = set()
    used_model_paths: set[str] = set()
    sorted_models: list[dict[str, Any]] = []
    app_path_changes: dict[str, str] = {}
    dup_models = 0

    all_model_candidates: list[tuple[Path, str, str | None]] = (
        [(p, rel, None) for p, rel in existing_glbs]
        + [(p, rel, ext) for p, rel, ext in converted_entries]
    )

    for src, orig_rel, converted_from in all_model_candidates:
        try:
            digest = sha256_file(src)
        except OSError as e:
            errors.append({"stage": "model_hash", "source": orig_rel, "error": str(e)})
            continue
        if digest in model_hashes:
            dup_models += 1
            continue
        model_hashes.add(digest)

        cat = categorize_model(Path(orig_rel).stem, orig_rel)
        target_dir = root / cat
        dst = unique_dest_path(target_dir, Path(orig_rel).stem, ".glb", used_model_paths)
        try:
            shutil.copy2(src, dst)
        except OSError as e:
            errors.append({"stage": "model_move", "source": orig_rel, "error": str(e)})
            continue

        rel_dst = norm_rel(dst, root)
        if orig_rel.lower().startswith("models/path_of_sparks/"):
            app_path_changes[orig_rel] = rel_dst
        sorted_models.append({
            "path": rel_dst,
            "category": cat,
            "name": dst.stem,
            "size_bytes": dst.stat().st_size,
            "sha256": digest,
            "source": orig_rel,
            "converted_from": converted_from,
            "thumbnail": None,
        })

    print(f"[MODELS] Sorted {len(sorted_models)} unique GLB models ({dup_models} SHA-256 duplicates removed).")

    # 7. Deduplicate, resize (max 1024px), optimize, and sort textures
    print("[TEXTURES] Deduplicating (SHA-256), resizing to max 1K, optimizing, and sorting...")
    tex_src_hashes: set[str] = set()
    used_tex_paths: set[str] = set()
    sorted_textures: list[dict[str, Any]] = []
    dup_textures = 0
    resized_textures = 0

    # Sort so Facade017 and higher-res PBR maps are processed deterministically
    source_images.sort(key=lambda x: x[1].lower())

    for src, orig_rel in source_images:
        try:
            digest = sha256_file(src)
        except OSError as e:
            errors.append({"stage": "texture_hash", "source": orig_rel, "error": str(e)})
            continue
        if digest in tex_src_hashes:
            dup_textures += 1
            continue
        tex_src_hashes.add(digest)

        cat = categorize_texture(src.stem, orig_rel)
        target_dir = root / cat
        stem_l = src.stem.lower()

        try:
            with Image.open(src) as im:
                im.load()
                w, h = im.size
                if max(w, h) > MAX_TEX_DIM:
                    scale = MAX_TEX_DIM / float(max(w, h))
                    nw = max(1, int(round(w * scale)))
                    nh = max(1, int(round(h * scale)))
                    im = im.resize((nw, nh), Image.Resampling.LANCZOS)
                    w, h = nw, nh
                    resized_textures += 1

                keep_png = (cat == "textures/props") and has_real_alpha(im)

                if cat == "textures/buildings" and stem_l in BUILDING_CANONICAL_MAP:
                    canon_name = BUILDING_CANONICAL_MAP[stem_l]
                    dst = target_dir / canon_name
                    used_tex_paths.add(dst.as_posix().lower())
                    keep_png = False
                elif keep_png:
                    dst = unique_dest_path(target_dir, src.stem, ".png", used_tex_paths)
                else:
                    dst = unique_dest_path(target_dir, src.stem, ".jpg", used_tex_paths)

                if keep_png:
                    if im.mode not in ("RGBA", "LA", "RGB", "L"):
                        im = im.convert("RGBA")
                    im.save(dst, format="PNG", optimize=True)
                    out_fmt = "PNG"
                else:
                    if im.mode in ("RGBA", "LA"):
                        # Composite on neutral mid-gray/black? Use black for normal/rough/mask, white for color if needed
                        bg = Image.new("RGB", im.size, (0, 0, 0))
                        alpha = im.convert("RGBA").getchannel("A")
                        bg.paste(im.convert("RGB"), mask=alpha)
                        im = bg
                    elif im.mode != "RGB":
                        im = im.convert("RGB")
                    im.save(dst, format="JPEG", quality=JPEG_QUALITY, optimize=True)
                    out_fmt = "JPEG"

                sorted_textures.append({
                    "path": norm_rel(dst, root),
                    "category": cat,
                    "size_bytes": dst.stat().st_size,
                    "sha256": digest,
                    "source": orig_rel,
                    "dimensions": f"{w}x{h}",
                    "format": out_fmt,
                })
        except Exception as e:
            errors.append({"stage": "texture_optimize", "source": orig_rel, "error": str(e)})

    print(
        f"[TEXTURES] Sorted {len(sorted_textures)} unique textures "
        f"({dup_textures} duplicates removed, {resized_textures} resized to <=1024px)."
    )

    # 8. Render 256x256 .jpg thumbnails for every sorted .glb model
    thumbs_ok = 0
    thumbs_dir = root / "images_2d" / "thumbs"
    if not args.skip_thumbs and blender_exe and sorted_models:
        print(f"[THUMBS] Rendering {THUMB_SIZE}x{THUMB_SIZE} JPG thumbnails for {len(sorted_models)} models...")
        used_thumb_names: set[str] = set()
        thumb_tasks: list[dict[str, Any]] = []
        for entry in sorted_models:
            stem = entry["name"]
            candidate_name = stem
            if candidate_name.lower() in used_thumb_names:
                cat_tag = entry["category"].split("/")[-1]
                candidate_name = f"{cat_tag}_{stem}"
            idx = 2
            base_name = candidate_name
            while candidate_name.lower() in used_thumb_names:
                candidate_name = f"{base_name}_{idx}"
                idx += 1
            used_thumb_names.add(candidate_name.lower())
            dst = thumbs_dir / f"{candidate_name}.jpg"
            thumb_tasks.append({
                "src": str(root / entry["path"]),
                "dst": str(dst),
                "entry": entry,
            })

        res_list = run_blender_batch(
            blender_exe,
            BLENDER_THUMB_CODE,
            [{"src": t["src"], "dst": t["dst"]} for t in thumb_tasks],
            {"thumb_size": THUMB_SIZE},
            chunk_size=args.thumb_chunk,
            label="THUMBS",
        )
        by_dst = {r["dst"]: r for r in res_list}
        for t in thumb_tasks:
            r = by_dst.get(t["dst"])
            if r and r.get("ok"):
                t["entry"]["thumbnail"] = norm_rel(Path(t["dst"]), root)
                thumbs_ok += 1
            else:
                errors.append({
                    "stage": "thumbnail",
                    "model": t["entry"]["path"],
                    "error": r.get("error") if r else "missing_result",
                })
        print(f"[THUMBS] Rendered {thumbs_ok}/{len(sorted_models)} thumbnails.")
    elif not args.skip_thumbs and not blender_exe:
        print("[THUMBS] Skipped (Blender CLI not found).")

    # 9. Clean up staging folder, leftover source/incompatible/duplicate files, and empty directories
    print("[CLEANUP] Removing staging folder, leftover source files, and empty directories...")
    if staging_dir.exists():
        shutil.rmtree(staging_dir, ignore_errors=True)

    deleted_files = 0
    for dp, _, fn in os.walk(root):
        dp_path = Path(dp)
        for f in fn:
            p = dp_path / f
            rel = norm_rel(p, root)
            if is_protected(rel):
                continue
            rel_parent = "/".join(rel.split("/")[:-1]).lower()
            if rel_parent in target_dir_set:
                continue
            try:
                p.unlink()
                deleted_files += 1
            except OSError as e:
                errors.append({"stage": "cleanup_file", "path": rel, "error": str(e)})

    # Remove empty folders (bottom-up), preserving exact target directories
    deleted_dirs = 0
    for dp, dn, fn in os.walk(root, topdown=False):
        dp_path = Path(dp)
        if dp_path == root:
            continue
        rel = norm_rel(dp_path, root).lower()
        if rel in target_dir_set:
            continue
        if any(rel.startswith(pref.rstrip("/")) for pref in PROTECTED_REL_PREFIXES):
            continue
        try:
            if not any(dp_path.iterdir()):
                dp_path.rmdir()
                deleted_dirs += 1
        except OSError:
            pass

    after_bytes = dir_size_bytes(root)
    saved_bytes = max(0, before_bytes - after_bytes)

    # Category counts summary
    model_cat_counts = dict(sorted(collections.Counter(m["category"] for m in sorted_models).items()))
    tex_cat_counts = dict(sorted(collections.Counter(t["category"] for t in sorted_textures).items()))

    asset_map = {
        "generated_at": datetime.datetime.now().isoformat(timespec="seconds"),
        "workspace": str(root),
        "backup_path": backup_path,
        "backup_mode": backup_mode,
        "blender_path": blender_exe,
        "stats": {
            "size_before_bytes": before_bytes,
            "size_after_bytes": after_bytes,
            "space_saved_bytes": saved_bytes,
            "size_before_human": format_gb(before_bytes),
            "size_after_human": format_gb(after_bytes),
            "space_saved_human": format_gb(saved_bytes),
            "models_total": len(sorted_models),
            "models_converted": len(converted_entries),
            "models_duplicate_removed": dup_models,
            "models_redundant_format_skipped": deduped_format_count,
            "models_by_category": model_cat_counts,
            "textures_total": len(sorted_textures),
            "textures_resized_to_1k": resized_textures,
            "textures_duplicate_removed": dup_textures,
            "textures_by_category": tex_cat_counts,
            "thumbnails_rendered": thumbs_ok,
            "leftover_files_deleted": deleted_files,
            "empty_dirs_deleted": deleted_dirs,
            "skipped_counts": dict(sorted(skipped_counts.items())),
            "error_count": len(errors),
        },
        "app_path_changes": app_path_changes,
        "skipped_large_scenes": skipped_large_scenes,
        "skipped_files_sample": skipped_files,
        "errors": errors,
        "models": sorted_models,
        "textures": sorted_textures,
    }

    map_path = root / "asset_map.json"
    map_path.write_text(json.dumps(asset_map, indent=2), encoding="utf-8")

    print("\n=== SUMMARY ===")
    print(f"Backup:            {backup_path} ({backup_mode})")
    print(f"Size before:       {format_gb(before_bytes)}")
    print(f"Size after:        {format_gb(after_bytes)}")
    print(f"Space saved:       {format_gb(saved_bytes)}")
    print(f"Models sorted:     {len(sorted_models)} ({len(converted_entries)} converted, {dup_models} dupes removed)")
    print(f"Textures sorted:   {len(sorted_textures)} ({resized_textures} resized, {dup_textures} dupes removed)")
    print(f"Thumbnails made:   {thumbs_ok}")
    print(f"Deleted leftovers: {deleted_files} files, {deleted_dirs} empty dirs")
    print(f"Errors:            {len(errors)}")
    print(f"Asset map written: {map_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
