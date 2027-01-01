import json
import os
import struct
import urllib.request

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODELS_DIR = os.path.join(BASE_DIR, "models")
ASSET_MAP_PATH = os.path.join(BASE_DIR, "asset_map.json")

CATEGORIES = {
    "avatars": [
        "casual_male", "casual_female", "formal_suit", "evening_gown", "streetwear_hoodie",
        "summer_dress", "athletic_fit", "leather_jacket", "cozy_sweater", "party_outfit",
        "beach_wear", "winter_coat", "business_casual", "denim_style", "retro_80s",
        "cyber_neon", "royal_attire", "chef_outfit", "pilot_uniform", "rockstar_look",
        "boho_chic", "varsity_jacket", "tuxedo_classic", "cocktail_dress", "skater_style",
        "lounge_pajamas", "festival_outfit", "detective_trench", "knight_armor", "space_suit"
    ],
    "accessories": [
        "crown_gold", "rose_bouquet", "heart_balloon", "sunglasses_aviator", "top_hat",
        "cowboy_hat", "baseball_cap", "tiara_sparkle", "acoustic_guitar", "coffee_cup",
        "gift_box", "champagne_glass", "camera_retro", "headphones_studio", "backpack_mini",
        "purse_clutch", "umbrella_red", "magic_wand", "lantern_glow", "puppy_companion",
        "kitten_companion", "teddy_bear", "trophy_cup", "flower_crown", "bow_tie",
        "scarf_winter", "watch_luxury", "skateboard_deck", "balloon_bunch", "picnic_basket"
    ],
    "cars": [
        "sedan_classic", "sports_coupe", "convertible_red", "suv_luxury", "pickup_truck",
        "muscle_car", "roadster_pink", "hatchback_city", "supercar_v8", "van_camper",
        "taxi_cab", "police_cruiser", "limousine_stretch", "jeep_offroad", "compact_ev",
        "race_car_gt", "vintage_50s", "station_wagon", "buggy_dune", "coupe_turbo",
        "minivan_family", "delivery_van", "hot_rod", "drift_car", "rally_car",
        "luxury_gt", "micro_car", "concept_future", "monster_truck", "golf_cart"
    ],
    "board": [
        "college_campus", "career_tower", "cafe_bistro", "house_starter", "mansion_luxury",
        "bridge_arch", "spin_wheel", "monopoly_house", "monopoly_hotel", "fountain_plaza",
        "archway_hearts", "streetlamp_vintage", "cinema_theater", "arcade_palace", "bakery_shop",
        "flower_shop", "jewelry_store", "beach_resort", "ferris_wheel", "park_gazebo",
        "bank_vault", "train_station", "diner_retro", "spa_retreat", "art_gallery",
        "bookstore_cozy", "lighthouse_point", "clock_tower", "tree_oak", "bench_park"
    ]
}

def make_minimal_glb(filepath):
    gltf = {
        "asset": {"version": "2.0", "generator": "AfterHours3D-SlotGen"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}}]}],
        "buffers": [{"byteLength": 36}],
        "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": 36}],
        "accessors": [{
            "bufferView": 0,
            "componentType": 5126,
            "count": 3,
            "type": "VEC3",
            "min": [-0.2, 0.0, -0.2],
            "max": [0.2, 0.4, 0.2]
        }]
    }
    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    bin_bytes = struct.pack(
        "<9f",
        -0.2, 0.0, 0.0,
         0.2, 0.0, 0.0,
         0.0, 0.4, 0.0
    )

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    header = struct.pack("<4sII", b"glTF", 2, total_length)
    json_chunk = struct.pack("<I4s", len(json_bytes), b"JSON") + json_bytes
    bin_chunk = struct.pack("<I4s", len(bin_bytes), b"BIN\x00") + bin_bytes

    with open(filepath, "wb") as f:
        f.write(header + json_chunk + bin_chunk)

def main():
    if os.path.exists(ASSET_MAP_PATH):
        with open(ASSET_MAP_PATH, "r", encoding="utf-8") as f:
            try:
                asset_map = json.load(f)
            except json.JSONDecodeError:
                asset_map = {}
    else:
        asset_map = {}

    key_map = {
        "avatars": "avatars",
        "accessories": "accessories",
        "cars": "cars",
        "board": "boardProps"
    }

    created = 0
    for folder, names in CATEGORIES.items():
        folder_path = os.path.join(MODELS_DIR, folder)
        os.makedirs(folder_path, exist_ok=True)
        map_key = key_map[folder]
        if map_key not in asset_map or not isinstance(asset_map[map_key], dict):
            asset_map[map_key] = {}

        for name in names:
            filename = f"{name}.glb"
            full_path = os.path.join(folder_path, filename)
            if not os.path.exists(full_path):
                make_minimal_glb(full_path)
                created += 1
            asset_map[map_key][name] = f"./models/{folder}/{filename}"

    with open(ASSET_MAP_PATH, "w", encoding="utf-8") as f:
        json.dump(asset_map, f, indent=2)

    print(f"Done! Created {created} new .glb files and synced 120 slots in asset_map.json.")

if __name__ == "__main__":
    main()
