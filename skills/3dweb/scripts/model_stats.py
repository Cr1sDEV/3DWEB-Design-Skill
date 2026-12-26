"""Compact, read-only glTF 2.0 inventory and quality audit. Does not fetch referenced buffers."""
import argparse
import base64
import binascii
import json
import math
from pathlib import Path
import struct
import sys
from urllib.parse import unquote_to_bytes

MAX_JSON = 32 * 1024 * 1024
MAX_TEXTURE_DIM = 2048
IDENTITY = (
    1.0, 0.0, 0.0, 0.0,
    0.0, 1.0, 0.0, 0.0,
    0.0, 0.0, 1.0, 0.0,
    0.0, 0.0, 0.0, 1.0,
)
JPEG_SOF_MARKERS = frozenset({
    0xC0, 0xC1, 0xC2, 0xC3,
    0xC5, 0xC6, 0xC7,
    0xC9, 0xCA, 0xCB,
    0xCD, 0xCE, 0xCF,
})


def _load_with_bin(path):
    size = path.stat().st_size
    bin_info = None
    with path.open("rb") as stream:
        if stream.read(4) == b"glTF":
            version, total, length, tag = struct.unpack("<III4s", stream.read(16))
            if version != 2 or total != size or tag != b"JSON" or length > total - 20:
                raise ValueError("cabecera GLB 2 no válida")
            if length > MAX_JSON:
                raise ValueError("JSON mayor de 32 MiB")
            json_bytes = stream.read(length)
            bin_header_pos = 20 + length
            if bin_header_pos + 8 <= total:
                bin_len, bin_tag = struct.unpack("<I4s", stream.read(8))
                if bin_tag == b"BIN\x00" and bin_len <= total - (bin_header_pos + 8):
                    bin_info = (bin_header_pos + 8, bin_len)
        else:
            stream.seek(0)
            length = size
            if length > MAX_JSON:
                raise ValueError("JSON mayor de 32 MiB")
            json_bytes = stream.read(length)
        doc = json.loads(json_bytes.decode("utf-8-sig"))
    if doc["asset"]["version"] != "2.0":
        raise ValueError("se requiere glTF 2.0")
    return doc, size, bin_info


def load(path):
    doc, size, _ = _load_with_bin(path)
    return doc, size


def number(value):
    if type(value) is not int or value < 0:
        raise ValueError("índice o recuento no válido")
    return value


def _is_num(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def triangles(doc, primitive):
    mode = primitive.get("mode", 4)
    if mode not in (4, 5, 6):
        return 0
    if "indices" in primitive:
        key = primitive["indices"]
    else:
        attrs = primitive.get("attributes") or {}
        if "POSITION" not in attrs:
            return 0
        key = attrs["POSITION"]
    count = number(doc["accessors"][number(key)]["count"])
    return count // 3 if mode == 4 else max(0, count - 2)


def _decode_data_uri(uri):
    if not isinstance(uri, str) or not uri.startswith("data:"):
        return None
    comma = uri.find(",")
    if comma < 0:
        return None
    header = uri[5:comma]
    payload = uri[comma + 1:]
    try:
        if ";base64" in header.lower():
            return base64.b64decode(payload, validate=False)
        return unquote_to_bytes(payload)
    except (ValueError, binascii.Error):
        return None


def _parse_image_header(data):
    """Return (format_name, width, height) from PNG, JPEG, WebP, or KTX2 bytes."""
    if not data or len(data) < 12:
        return None
    # PNG: 8-byte signature + IHDR chunk
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) >= 24 and data[12:16] == b"IHDR":
        w, h = struct.unpack(">II", data[16:24])
        if w > 0 and h > 0:
            return ("png", w, h)
        return None
    # KTX2: 12-byte identifier + vkFormat + typeSize + pixelWidth + pixelHeight
    if data[:12] == b"\xabKTX 20\xbb\r\n\x1a\n" and len(data) >= 28:
        w, h = struct.unpack("<II", data[20:28])
        if w > 0 and h > 0:
            return ("ktx2", w, h)
        return None
    # WebP: RIFF....WEBP + VP8 / VP8L / VP8X
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP" and len(data) >= 25:
        tag = data[12:16]
        if tag == b"VP8 " and len(data) >= 30 and data[23:26] == b"\x9d\x01\x2a":
            w, h = struct.unpack("<HH", data[26:30])
            w &= 0x3FFF
            h &= 0x3FFF
            if w > 0 and h > 0:
                return ("webp", w, h)
        elif tag == b"VP8L" and data[20] == 0x2F:
            bits = struct.unpack("<I", data[21:25])[0]
            w = (bits & 0x3FFF) + 1
            h = ((bits >> 14) & 0x3FFF) + 1
            if w > 0 and h > 0:
                return ("webp", w, h)
        elif tag == b"VP8X" and len(data) >= 30:
            w = 1 + (data[24] | (data[25] << 8) | (data[26] << 16))
            h = 1 + (data[27] | (data[28] << 8) | (data[29] << 16))
            if w > 0 and h > 0:
                return ("webp", w, h)
        return None
    # JPEG: SOI 0xFFD8 followed by marker segments until SOF*
    if data[:2] == b"\xff\xd8":
        i = 2
        n = len(data)
        while i < n:
            if data[i] != 0xFF:
                i += 1
                continue
            while i < n and data[i] == 0xFF:
                i += 1
            if i >= n:
                break
            marker = data[i]
            i += 1
            if marker in (0xD8, 0xD9, 0x01) or (0xD0 <= marker <= 0xD7):
                continue
            if i + 2 > n:
                break
            seg_len = struct.unpack(">H", data[i:i + 2])[0]
            if seg_len < 2:
                break
            if marker in JPEG_SOF_MARKERS:
                if i + 7 <= n:
                    h, w = struct.unpack(">HH", data[i + 3:i + 7])
                    if w > 0 and h > 0:
                        return ("jpeg", w, h)
                break
            if marker == 0xDA:  # Start of Scan
                break
            i += seg_len
        return None
    return None


def _mat4_mul(a, b):
    out = [0.0] * 16
    for col in range(4):
        c4 = col * 4
        b0, b1, b2, b3 = b[c4], b[c4 + 1], b[c4 + 2], b[c4 + 3]
        out[c4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3
        out[c4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3
        out[c4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3
        out[c4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3
    return tuple(out)


def _mat3_det(m):
    return (
        m[0] * (m[5] * m[10] - m[6] * m[9])
        - m[4] * (m[1] * m[10] - m[2] * m[9])
        + m[8] * (m[1] * m[6] - m[2] * m[5])
    )


def _node_local_matrix(node):
    """Return (mat4, has_nan) for a glTF node (column-major)."""
    if "matrix" in node:
        raw = node["matrix"]
        if isinstance(raw, list) and len(raw) == 16 and all(_is_num(v) for v in raw):
            vals = tuple(float(v) for v in raw)
            return vals, any(not math.isfinite(v) for v in vals)
        return IDENTITY, True

    t = node.get("translation", (0.0, 0.0, 0.0))
    r = node.get("rotation", (0.0, 0.0, 0.0, 1.0))
    s = node.get("scale", (1.0, 1.0, 1.0))
    if (not isinstance(t, (list, tuple)) or len(t) != 3 or not all(_is_num(v) for v in t) or
            not isinstance(r, (list, tuple)) or len(r) != 4 or not all(_is_num(v) for v in r) or
            not isinstance(s, (list, tuple)) or len(s) != 3 or not all(_is_num(v) for v in s)):
        return IDENTITY, True

    tx, ty, tz = float(t[0]), float(t[1]), float(t[2])
    qx, qy, qz, qw = float(r[0]), float(r[1]), float(r[2]), float(r[3])
    sx, sy, sz = float(s[0]), float(s[1]), float(s[2])
    if any(not math.isfinite(v) for v in (tx, ty, tz, qx, qy, qz, qw, sx, sy, sz)):
        return IDENTITY, True

    qlen = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
    if qlen > 0.0:
        qx, qy, qz, qw = qx / qlen, qy / qlen, qz / qlen, qw / qlen
    else:
        qx, qy, qz, qw = 0.0, 0.0, 0.0, 1.0

    xx, yy, zz = qx * qx, qy * qy, qz * qz
    xy, xz, yz = qx * qy, qx * qz, qy * qz
    wx, wy, wz = qw * qx, qw * qy, qw * qz

    mat = (
        (1.0 - 2.0 * (yy + zz)) * sx,
        (2.0 * (xy + wz)) * sx,
        (2.0 * (xz - wy)) * sx,
        0.0,
        (2.0 * (xy - wz)) * sy,
        (1.0 - 2.0 * (xx + zz)) * sy,
        (2.0 * (yz + wx)) * sy,
        0.0,
        (2.0 * (xz + wy)) * sz,
        (2.0 * (yz - wx)) * sz,
        (1.0 - 2.0 * (xx + yy)) * sz,
        0.0,
        tx, ty, tz, 1.0,
    )
    return mat, any(not math.isfinite(v) for v in mat)


def _transform_point(m, x, y, z):
    w = m[3] * x + m[7] * y + m[11] * z + m[15]
    px = m[0] * x + m[4] * y + m[8] * z + m[12]
    py = m[1] * x + m[5] * y + m[9] * z + m[13]
    pz = m[2] * x + m[6] * y + m[10] * z + m[14]
    if w != 1.0 and w != 0.0 and math.isfinite(w):
        px, py, pz = px / w, py / w, pz / w
    return px, py, pz


def _material_texcoords(obj, depth=0):
    coords = set()
    if depth > 4 or not isinstance(obj, dict):
        return coords
    for key, val in obj.items():
        if not isinstance(val, dict):
            continue
        if key.endswith("Texture") and "index" in val:
            tc = val.get("texCoord", 0)
            ext = (val.get("extensions") or {}).get("KHR_texture_transform")
            if isinstance(ext, dict) and "texCoord" in ext:
                tc = ext["texCoord"]
            if type(tc) is int and tc >= 0:
                coords.add(tc)
        else:
            coords.update(_material_texcoords(val, depth + 1))
    return coords


def _extract_image_bytes(path, doc, image, bin_info, buffer_cache):
    if "bufferView" in image:
        bv_idx = number(image["bufferView"])
        bv = doc["bufferViews"][bv_idx]
        buf_idx = number(bv.get("buffer", 0))
        byte_offset = number(bv.get("byteOffset", 0))
        byte_length = number(bv.get("byteLength", 0))
        if buf_idx == 0 and bin_info is not None:
            bin_offset, bin_len = bin_info
            if byte_offset + byte_length <= bin_len and byte_length > 0:
                read_len = min(byte_length, 65536)
                with path.open("rb") as stream:
                    stream.seek(bin_offset + byte_offset)
                    head = stream.read(read_len)
                    if head[:2] == b"\xff\xd8" and read_len < byte_length and _parse_image_header(head) is None:
                        more = min(byte_length, 2 * 1024 * 1024) - read_len
                        if more > 0:
                            head += stream.read(more)
                return head
        buffers = doc.get("buffers", [])
        if buf_idx < len(buffers):
            uri = buffers[buf_idx].get("uri")
            if isinstance(uri, str) and uri.startswith("data:"):
                if buf_idx not in buffer_cache:
                    buffer_cache[buf_idx] = _decode_data_uri(uri)
                raw_buf = buffer_cache[buf_idx]
                if raw_buf is not None and byte_offset + byte_length <= len(raw_buf):
                    return raw_buf[byte_offset:byte_offset + byte_length]
        return None
    if isinstance(image.get("uri"), str) and image["uri"].startswith("data:"):
        return _decode_data_uri(image["uri"])
    return None


def _round_vec(vec):
    return [round(v, 6) for v in vec]


def inventory(path):
    path = Path(path)
    doc, size, bin_info = _load_with_bin(path)
    accessors = doc.get("accessors", [])
    meshes = doc.get("meshes", [])
    materials = doc.get("materials", [])
    nodes = doc.get("nodes", [])
    scenes = doc.get("scenes", [])
    images = doc.get("images", [])

    # Material PBR analysis
    material_texcoords = [_material_texcoords(m) if isinstance(m, dict) else set() for m in materials]
    alpha_blend_materials = 0
    double_sided_materials = 0
    double_sided_blend = 0
    unlit_materials = 0
    mirror_plastic_materials = 0
    for mat in materials:
        if not isinstance(mat, dict):
            continue
        is_blend = mat.get("alphaMode") == "BLEND"
        is_double = bool(mat.get("doubleSided"))
        exts = mat.get("extensions") or {}
        is_unlit = "KHR_materials_unlit" in exts
        if is_blend:
            alpha_blend_materials += 1
        if is_double:
            double_sided_materials += 1
        if is_blend and is_double:
            double_sided_blend += 1
        if is_unlit:
            unlit_materials += 1
        pbr_mr = mat.get("pbrMetallicRoughness") or {}
        has_mr_tex = "metallicRoughnessTexture" in pbr_mr
        has_trans = "KHR_materials_transmission" in exts
        if not is_unlit and not has_mr_tex and not has_trans:
            rough = pbr_mr.get("roughnessFactor", 1.0)
            metal = pbr_mr.get("metallicFactor", 1.0)
            if _is_num(rough) and _is_num(metal) and rough <= 0.02 and (metal > 0.3 or rough == 0):
                mirror_plastic_materials += 1

    # Per-mesh geometry & local bounds extraction
    weights = []
    primitives = 0
    vertices_by_mesh_total = 0
    missing_normals = 0
    missing_uvs_for_textured = 0
    unindexed_primitives = 0
    used_materials = set()
    mesh_tri_counts = []
    mesh_prim_counts = []
    mesh_local_boxes = []
    has_nan_bounds = False

    for i, mesh in enumerate(meshes):
        prims = mesh.get("primitives") or []
        if not isinstance(prims, list):
            prims = []
        primitives += len(prims)
        mesh_prim_counts.append(len(prims))
        tri_total = 0
        local_boxes = []
        for p in prims:
            if not isinstance(p, dict):
                continue
            tri_total += triangles(doc, p)
            attrs = p.get("attributes") or {}
            if not isinstance(attrs, dict):
                attrs = {}
            if "indices" not in p and "POSITION" in attrs:
                unindexed_primitives += 1
            mat_idx = p.get("material")
            mat_is_unlit = False
            req_tcs = set()
            if type(mat_idx) is int and 0 <= mat_idx < len(materials):
                used_materials.add(mat_idx)
                mat_exts = (materials[mat_idx].get("extensions") or {}) if isinstance(materials[mat_idx], dict) else {}
                mat_is_unlit = "KHR_materials_unlit" in mat_exts
                req_tcs = material_texcoords[mat_idx]
            mode = p.get("mode", 4)
            if mode in (4, 5, 6) and not mat_is_unlit and "NORMAL" not in attrs:
                missing_normals += 1
            if req_tcs and any(f"TEXCOORD_{tc}" not in attrs for tc in req_tcs):
                missing_uvs_for_textured += 1
            if "POSITION" in attrs:
                pos_acc = accessors[number(attrs["POSITION"])]
                vertices_by_mesh_total += number(pos_acc["count"])
                amin = pos_acc.get("min")
                amax = pos_acc.get("max")
                if isinstance(amin, list) and isinstance(amax, list) and len(amin) >= 3 and len(amax) >= 3:
                    coords = amin[:3] + amax[:3]
                    if all(_is_num(v) and math.isfinite(v) for v in coords):
                        local_boxes.append((
                            (float(amin[0]), float(amin[1]), float(amin[2])),
                            (float(amax[0]), float(amax[1]), float(amax[2])),
                        ))
                    else:
                        has_nan_bounds = True
        mesh_tri_counts.append(tri_total)
        mesh_local_boxes.append(local_boxes)
        weights.append({"index": i, "triangles": tri_total})

    # Scene -> node hierarchy traversal
    root_nodes = []
    if isinstance(scenes, list) and scenes:
        scene_idx = doc.get("scene", 0)
        if type(scene_idx) is not int or not (0 <= scene_idx < len(scenes)):
            scene_idx = 0
        sc_nodes = scenes[scene_idx].get("nodes", []) if isinstance(scenes[scene_idx], dict) else []
        root_nodes = [n for n in sc_nodes if type(n) is int and 0 <= n < len(nodes)]
    elif isinstance(nodes, list) and nodes:
        child_set = set()
        for node in nodes:
            if isinstance(node, dict):
                for c in node.get("children", []):
                    if type(c) is int:
                        child_set.add(c)
        root_nodes = [idx for idx in range(len(nodes)) if idx not in child_set]

    scene_triangles = 0
    scene_draw_calls = 0
    used_meshes = set()
    neg_scale_node_ids = set()
    world_min = None
    world_max = None

    def _visit(node_idx, parent_mat, stack):
        nonlocal scene_triangles, scene_draw_calls, world_min, world_max, has_nan_bounds
        if node_idx in stack or not (0 <= node_idx < len(nodes)):
            return
        node = nodes[node_idx]
        if not isinstance(node, dict):
            return
        local_mat, local_nan = _node_local_matrix(node)
        if local_nan:
            has_nan_bounds = True
        else:
            if _mat3_det(local_mat) < 0.0:
                neg_scale_node_ids.add(node_idx)
        world_mat = _mat4_mul(parent_mat, local_mat)
        if any(not math.isfinite(v) for v in world_mat):
            has_nan_bounds = True

        mesh_idx = node.get("mesh")
        if type(mesh_idx) is int and 0 <= mesh_idx < len(meshes):
            used_meshes.add(mesh_idx)
            scene_triangles += mesh_tri_counts[mesh_idx]
            scene_draw_calls += mesh_prim_counts[mesh_idx]
            for bmin, bmax in mesh_local_boxes[mesh_idx]:
                for x in (bmin[0], bmax[0]):
                    for y in (bmin[1], bmax[1]):
                        for z in (bmin[2], bmax[2]):
                            px, py, pz = _transform_point(world_mat, x, y, z)
                            if not (math.isfinite(px) and math.isfinite(py) and math.isfinite(pz)):
                                has_nan_bounds = True
                                continue
                            if world_min is None:
                                world_min = [px, py, pz]
                                world_max = [px, py, pz]
                            else:
                                if px < world_min[0]: world_min[0] = px
                                if py < world_min[1]: world_min[1] = py
                                if pz < world_min[2]: world_min[2] = pz
                                if px > world_max[0]: world_max[0] = px
                                if py > world_max[1]: world_max[1] = py
                                if pz > world_max[2]: world_max[2] = pz

        next_stack = stack | {node_idx}
        for child in node.get("children", []):
            if type(child) is int:
                _visit(child, world_mat, next_stack)

    for root in root_nodes:
        _visit(root, IDENTITY, frozenset())

    if world_min is not None and world_max is not None:
        bsize = [world_max[i] - world_min[i] for i in range(3)]
        bcenter = [(world_min[i] + world_max[i]) * 0.5 for i in range(3)]
        if all(math.isfinite(v) for v in bsize + bcenter):
            max_extent = max(bsize)
            y_tol = max(0.01, max_extent * 0.02)
            xz_tol = max(0.05, max_extent * 0.25)
            bounds = {
                "min": _round_vec(world_min),
                "max": _round_vec(world_max),
                "size": _round_vec(bsize),
                "center": _round_vec(bcenter),
                "max_extent": round(max_extent, 6),
                "grounded_y0": abs(world_min[1]) <= y_tol,
                "centered_xz": math.hypot(bcenter[0], bcenter[2]) <= xz_tol,
                "extreme_scale": max_extent < 0.01 or max_extent > 100.0,
                "has_nan_bounds": has_nan_bounds,
                "negative_scale_nodes": len(neg_scale_node_ids),
            }
        else:
            has_nan_bounds = True
            bounds = {
                "min": None,
                "max": None,
                "size": None,
                "center": None,
                "max_extent": None,
                "grounded_y0": None,
                "centered_xz": None,
                "extreme_scale": None,
                "has_nan_bounds": True,
                "negative_scale_nodes": len(neg_scale_node_ids),
            }
    else:
        bounds = {
            "min": None,
            "max": None,
            "size": None,
            "center": None,
            "max_extent": None,
            "grounded_y0": None,
            "centered_xz": None,
            "extreme_scale": None,
            "has_nan_bounds": has_nan_bounds,
            "negative_scale_nodes": len(neg_scale_node_ids),
        }

    # Images & embedded texture headers
    embedded = []
    buffer_cache = {}
    inspected = 0
    max_texture_dim = 0
    oversized_textures = 0
    estimated_gpu_bytes = 0
    formats = {}

    for index, image in enumerate(images):
        if not isinstance(image, dict):
            continue
        raw_img = None
        if "bufferView" in image:
            view = doc["bufferViews"][number(image["bufferView"])]
            embedded.append({"index": index, "bytes": number(view["byteLength"])})
            raw_img = _extract_image_bytes(path, doc, image, bin_info, buffer_cache)
        elif isinstance(image.get("uri"), str) and image["uri"].startswith("data:"):
            raw_img = _decode_data_uri(image["uri"])
            if raw_img is not None:
                embedded.append({"index": index, "bytes": len(raw_img)})
        if raw_img:
            parsed = _parse_image_header(raw_img)
            if parsed is not None:
                fmt, w, h = parsed
                inspected += 1
                dim = max(w, h)
                if dim > max_texture_dim:
                    max_texture_dim = dim
                if dim > MAX_TEXTURE_DIM:
                    oversized_textures += 1
                formats[fmt] = formats.get(fmt, 0) + 1
                bpp = 1 if fmt == "ktx2" else 4
                estimated_gpu_bytes += (w * h * bpp * 4) // 3

    external = sum(
        isinstance(obj, dict) and "uri" in obj and isinstance(obj["uri"], str) and not obj["uri"].startswith("data:")
        for obj in images + doc.get("buffers", [])
    )

    unused_meshes = len(meshes) - len(used_meshes)
    unused_materials = len(materials) - len(used_materials)

    geometry = {
        "scene_triangles": scene_triangles,
        "scene_draw_calls": scene_draw_calls,
        "vertices_by_mesh_total": vertices_by_mesh_total,
        "missing_normals": missing_normals,
        "missing_uvs_for_textured": missing_uvs_for_textured,
        "unindexed_primitives": unindexed_primitives,
        "unused_meshes": unused_meshes,
        "unused_materials": unused_materials,
    }
    textures_detail = {
        "inspected": inspected,
        "max_texture_dim": max_texture_dim,
        "oversized_textures": oversized_textures,
        "estimated_gpu_bytes": estimated_gpu_bytes,
        "formats": formats,
    }
    pbr = {
        "alpha_blend_materials": alpha_blend_materials,
        "double_sided_blend": double_sided_blend,
        "double_sided_materials": double_sided_materials,
        "unlit_materials": unlit_materials,
        "used_extensions": [str(e)[:64] for e in doc.get("extensionsUsed", [])[:24]],
        "mirror_plastic_materials": mirror_plastic_materials,
    }

    warnings = []
    if bounds["has_nan_bounds"]:
        warnings.append("bounds: valores NaN/Inf detectados en geometría o transformaciones")
    if bounds["extreme_scale"] is True:
        warnings.append(f"bounds: escala extrema (max_extent={bounds['max_extent']})")
    if bounds["negative_scale_nodes"] > 0:
        warnings.append(f"bounds: {bounds['negative_scale_nodes']} nodo(s) con escala negativa")
    if bounds["grounded_y0"] is False:
        warnings.append(f"bounds: modelo no apoyado en y=0 (min.y={bounds['min'][1]})")
    if bounds["centered_xz"] is False:
        warnings.append(f"bounds: pivote descentrado en XZ (center={bounds['center'][0]},{bounds['center'][2]})")
    if missing_normals > 0:
        warnings.append(f"geometry: {missing_normals} primitiva(s) sin atributo NORMAL")
    if missing_uvs_for_textured > 0:
        warnings.append(f"geometry: {missing_uvs_for_textured} primitiva(s) con textura pero sin TEXCOORD")
    if unindexed_primitives > 0:
        warnings.append(f"geometry: {unindexed_primitives} primitiva(s) sin índices (unindexed)")
    if unused_meshes > 0:
        warnings.append(f"geometry: {unused_meshes} malla(s) sin usar en la escena")
    if unused_materials > 0:
        warnings.append(f"geometry: {unused_materials} material(es) sin asignar")
    if oversized_textures > 0:
        warnings.append(f"textures: {oversized_textures} textura(s) > {MAX_TEXTURE_DIM}px (max={max_texture_dim}px)")
    if double_sided_blend > 0:
        warnings.append(f"pbr: {double_sided_blend} material(es) BLEND con doubleSided (riesgo de sorting)")
    if mirror_plastic_materials > 0:
        warnings.append(f"pbr: {mirror_plastic_materials} material(es) con roughness≈0 sin mapa (espejo/plástico)")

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
        "bounds": bounds,
        "geometry": geometry,
        "textures_detail": textures_detail,
        "pbr": pbr,
        "warnings": warnings,
    }


def has_critical_defects(stats):
    b = stats.get("bounds") or {}
    g = stats.get("geometry") or {}
    t = stats.get("textures_detail") or {}
    p = stats.get("pbr") or {}
    return bool(
        b.get("has_nan_bounds")
        or b.get("extreme_scale") is True
        or (b.get("negative_scale_nodes") or 0) > 0
        or (g.get("missing_normals") or 0) > 0
        or (p.get("double_sided_blend") or 0) > 0
        or (t.get("oversized_textures") or 0) > 0
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Salir con código distinto de 0 si hay defectos críticos",
    )
    args = parser.parse_args()
    try:
        stats = inventory(args.model)
        print(json.dumps(stats, separators=(",", ":")))
    except (OSError, ValueError, KeyError, TypeError, IndexError, AttributeError,
            struct.error, RecursionError) as error:
        sys.exit(f"Error de lectura glTF: {error}")
    if args.strict and has_critical_defects(stats):
        sys.exit(2)
