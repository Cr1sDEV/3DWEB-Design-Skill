"""Compact, read-only glTF 2.0 inventory. Does not fetch referenced buffers."""
import argparse
import json
from pathlib import Path
import struct
import sys

MAX_JSON = 32 * 1024 * 1024


def load(path):
    size = path.stat().st_size
    with path.open("rb") as stream:
        if stream.read(4) == b"glTF":
            version, total, length, tag = struct.unpack("<III4s", stream.read(16))
            if version != 2 or total != size or tag != b"JSON" or length > total - 20:
                raise ValueError("cabecera GLB 2 no válida")
        else:
            stream.seek(0)
            length = size
        if length > MAX_JSON:
            raise ValueError("JSON mayor de 32 MiB")
        doc = json.loads(stream.read(length).decode("utf-8-sig"))
    if doc["asset"]["version"] != "2.0":
        raise ValueError("se requiere glTF 2.0")
    return doc, size


def number(value):
    if type(value) is not int or value < 0:
        raise ValueError("índice o recuento no válido")
    return value


def triangles(doc, primitive):
    mode = primitive.get("mode", 4)
    if mode not in (4, 5, 6):
        return 0
    key = primitive["indices"] if "indices" in primitive else primitive["attributes"]["POSITION"]
    count = number(doc["accessors"][number(key)]["count"])
    return count // 3 if mode == 4 else max(0, count - 2)


def inventory(path):
    doc, size = load(path)
    meshes = doc.get("meshes", [])
    weights = []
    primitives = 0
    for i, mesh in enumerate(meshes):
        primitives += len(mesh["primitives"])
        count = sum(triangles(doc, p) for p in mesh["primitives"])
        weights.append({"index": i, "triangles": count})
    images = doc.get("images", [])
    embedded = []
    for index, image in enumerate(images):
        if "bufferView" in image:
            view = doc["bufferViews"][number(image["bufferView"])]
            embedded.append({"index": index, "bytes": number(view["byteLength"])})
    external = sum("uri" in obj and not obj["uri"].startswith("data:")
                   for obj in images + doc.get("buffers", []))
    return {
        "file_bytes": size,
        "external_uris_excluded": external,
        "meshes": len(meshes),
        "primitives": primitives,
        "triangles_by_mesh_total": sum(m["triangles"] for m in weights),
        "heaviest_meshes": sorted(weights, key=lambda m: -m["triangles"])[:3],
        "largest_image_views": sorted(embedded, key=lambda m: -m["bytes"])[:3],
        "required_extensions": [str(e)[:64] for e in doc.get("extensionsRequired", [])[:12]],
        **{k: len(doc.get(k, [])) for k in ("materials", "images", "textures", "animations")},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    try:
        print(json.dumps(inventory(parser.parse_args().model), separators=(",", ":")))
    except (OSError, ValueError, KeyError, TypeError, IndexError, AttributeError,
            struct.error, RecursionError) as error:
        sys.exit(f"Error de lectura glTF: {error}")
