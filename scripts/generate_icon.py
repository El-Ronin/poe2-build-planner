#!/usr/bin/env python3
"""Generates a valid multi-resolution PNG-encoded Windows ICO file at desktop/icon.ico."""

import os
import struct
import zlib


def make_png_rgba(size):
    """Creates an RGBA PNG image of a PoE 2 gold diamond sigil on dark obsidian."""
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    radius_outer = size * 0.44
    radius_mid = size * 0.34
    radius_inner = size * 0.16

    rows = []
    for y in range(size):
        row = bytearray([0])  # Filter type 0 (None)
        for x in range(size):
            dx = abs(x - cx)
            dy = abs(y - cy)
            manhattan = dx + dy
            dist_circ = (dx * dx + dy * dy) ** 0.5

            # Rounded dark obsidian background badge
            if dist_circ > size * 0.495 and max(dx, dy) > size * 0.42:
                # Corner fade for clean icon silhouette
                r, g, b, a = 0, 0, 0, 0
            elif radius_outer - max(1.2, size * 0.045) <= manhattan <= radius_outer:
                # Outer bright gold diamond frame
                r, g, b, a = 242, 210, 139, 255
            elif radius_mid - max(1.0, size * 0.025) <= manhattan <= radius_mid:
                # Secondary bronze/gold ring
                r, g, b, a = 186, 141, 68, 255
            elif manhattan <= radius_inner:
                # Glowing inner jewel core
                r, g, b, a = 248, 222, 155, 255
            else:
                # Dark obsidian interior
                r, g, b, a = 13, 16, 24, 255

            row.extend((r, g, b, a))
        rows.append(bytes(row))

    raw_data = b"".join(rows)
    compressed = zlib.compress(raw_data, 9)

    def png_chunk(chunk_type, data):
        chunk = chunk_type + data
        return struct.pack(">I", len(data)) + chunk + struct.pack(">I", zlib.crc32(chunk) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", compressed)
        + png_chunk(b"IEND", b"")
    )


def build_ico(sizes, out_path):
    images = [(sz, make_png_rgba(sz)) for sz in sizes]
    header = struct.pack("<HHH", 0, 1, len(images))
    offset = 6 + 16 * len(images)
    entries = []
    blobs = []
    for sz, png in images:
        w_byte = 0 if sz >= 256 else sz
        h_byte = 0 if sz >= 256 else sz
        entries.append(struct.pack("<BBBBHHII", w_byte, h_byte, 0, 0, 1, 32, len(png), offset))
        blobs.append(png)
        offset += len(png)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with open(out_path, "wb") as f:
        f.write(header)
        for e in entries:
            f.write(e)
        for b in blobs:
            f.write(b)
    return os.path.getsize(out_path)


if __name__ == "__main__":
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ico_path = os.path.join(root, "desktop", "icon.ico")
    total_bytes = build_ico([256, 64, 32, 16], ico_path)
    print(f"Generated {ico_path} ({total_bytes} bytes)")
