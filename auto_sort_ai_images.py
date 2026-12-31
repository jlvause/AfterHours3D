import re
import json
import base64
import urllib.request
from io import BytesIO
from pathlib import Path
from PIL import Image

ROOT = Path.cwd()
INCOMING = ROOT / "incoming_images"
INCOMING.mkdir(exist_ok=True)

# Points directly to your Acer Nitro 5 over Tailscale
OLLAMA_BASE_URL = "http://100.111.52.52:11434"
VISION_MODEL = "qwen2.5vl:3b"

ALLOWED_FOLDERS = [
    "textures/sky/day",
    "textures/sky/night",
    "textures/roads/road_leaves",
    "textures/roads/road_brick",
    "textures/roads/road",
    "textures/terrain/leaves",
    "textures/terrain/sand",
    "textures/terrain/snow",
    "textures/terrain/forest",
    "textures/terrain/rocky",
    "textures/house",
    "textures/household_items",
    "textures/clothing_accessories",
    "images_2d/to_convert_3d"
]

def classify_image_local(img_path: Path) -> dict:
    """Sends a compact 384px preview to qwen2.5vl:3b on your Nitro 5 over Tailscale."""
    with Image.open(img_path) as im:
        im = im.convert("RGB")
        im.thumbnail((384, 384))
        buf = BytesIO()
        im.save(buf, format="JPEG", quality=75)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    prompt = (
        "Analyze this game asset image and reply ONLY with valid JSON: "
        '{"folder": "<best match from list>", "filename": "<short_snake_case_name>"}.\n'
        "Allowed folders:\n" + "\n".join(ALLOWED_FOLDERS) + "\n"
        "Rules:\n"
        "- Isolated 3D object, car, spinner wheel, pet, furniture, or outfit to convert to 3D -> images_2d/to_convert_3d\n"
        "- Daytime, sunset, pink, snowy, or stormy sky -> textures/sky/day\n"
        "- Starry, midnight, or aurora night sky -> textures/sky/night\n"
        "- Top-down pink petal/autumn road -> textures/roads/road_leaves; boardwalk/brick road -> textures/roads/road_brick; asphalt -> textures/roads/road\n"
        "- Top-down petal/autumn ground -> textures/terrain/leaves; beach sand -> textures/terrain/sand; snow -> textures/terrain/snow; green grass -> textures/terrain/forest"
    )

    payload = {
        "model": VISION_MODEL,
        "stream": False,
        "format": "json",
        "messages": [{
            "role": "user",
            "content": prompt,
            "images": [b64]
        }]
    }

    req = urllib.request.Request(
        OLLAMA_BASE_URL + "/api/chat",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
        txt = data.get("message", {}).get("content", "{}")

    clean_json = re.sub(r"^```json|```$", "", txt.strip(), flags=re.MULTILINE).strip()
    return json.loads(clean_json)

def process_incoming():
    files = [p for p in INCOMING.iterdir() if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp")]
    if not files:
        print(f"Created {INCOMING}! Drop raw images inside it and run again.")
        return

    print(f"Scanning {len(files)} image(s) using {VISION_MODEL} on {OLLAMA_BASE_URL}...")
    for f in files:
        try:
            info = classify_image_local(f)
            folder = info.get("folder", "textures/terrain/forest")
            if folder not in ALLOWED_FOLDERS:
                folder = "textures/terrain/forest"
            stem = re.sub(r"[^a-z0-9]+", "_", info.get("filename", f.stem).lower()).strip("_") or "ai_asset"

            dst_dir = ROOT / folder
            dst_dir.mkdir(parents=True, exist_ok=True)
            dst_path = dst_dir / (stem + ".webp")
            counter = 2
            while dst_path.exists():
                dst_path = dst_dir / f"{stem}_{counter}.webp"
                counter += 1

            # Keep original resolution for 3D conversion candidates; resize textures to WebP
            if folder == "images_2d/to_convert_3d":
                with Image.open(f) as im:
                    im = im.convert("RGBA" if im.mode in ("RGBA", "LA") else "RGB")
                    im.save(dst_path, format="WEBP", quality=90)
            else:
                max_dim = 1024 if "sky" in folder else 512
                with Image.open(f) as im:
                    im = im.convert("RGBA" if im.mode in ("RGBA", "LA") else "RGB")
                    im.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                    im.save(dst_path, format="WEBP", quality=82)

            f.unlink()
            print(f"[Sorted] {f.name} -> {dst_path.relative_to(ROOT)}")
        except Exception as e:
            print(f"[Error] {f.name}: {e}")

    print("\nAll done! Run 'py rebuild_and_fix.py' next to update asset_map.json.")

if __name__ == "__main__":
    process_incoming()
