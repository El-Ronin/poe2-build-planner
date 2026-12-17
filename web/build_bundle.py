#!/usr/bin/env python3
"""Compiles PoE 2 skill tree data.json and asset atlas JSONs into poe2-tree-data.js."""

import glob
import json
import os


def trim_granted_skill(skill_obj):
    if not isinstance(skill_obj, dict):
        return skill_obj
    keep = ("typeLine", "baseType", "secDescrText", "properties", "gemTabs", "weaponRequirements")
    trimmed = {}
    for k in keep:
        if k in skill_obj:
            trimmed[k] = skill_obj[k]
    return trimmed


def trim_variant_effect(ve):
    if not isinstance(ve, dict):
        return ve
    out = dict(ve)
    if "grantedSkill" in out:
        out["grantedSkill"] = trim_granted_skill(out["grantedSkill"])
    return out


def trim_node(node):
    if not isinstance(node, dict):
        return node
    out = dict(node)
    if "grantedSkill" in out:
        out["grantedSkill"] = trim_granted_skill(out["grantedSkill"])
    if "variantEffects" in out and isinstance(out["variantEffects"], list):
        out["variantEffects"] = [trim_variant_effect(v) for v in out["variantEffects"]]
    return out


def main():
    web_dir = os.path.dirname(os.path.abspath(__file__))
    root_dir = os.path.dirname(web_dir)
    export_dir = os.path.join(root_dir, "poe2-skilltree-export-main")
    data_path = os.path.join(export_dir, "data.json")
    assets_dir = os.path.join(export_dir, "assets")
    out_path = os.path.join(web_dir, "poe2-tree-data.js")

    with open(data_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    # Trim non-essential web image metadata inside grantedSkill while keeping full mechanics
    if "nodes" in data:
        data["nodes"] = {k: trim_node(v) for k, v in data["nodes"].items()}
    if "skillOverrides" in data:
        data["skillOverrides"] = {k: trim_node(v) for k, v in data["skillOverrides"].items()}

    atlases = {}
    for json_path in sorted(glob.glob(os.path.join(assets_dir, "*.json"))):
        name = os.path.splitext(os.path.basename(json_path))[0]
        with open(json_path, "r", encoding="utf-8") as f:
            atlases[name] = json.load(f)

    data_js = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    atlases_js = json.dumps(atlases, ensure_ascii=False, separators=(",", ":"))

    bundle = (
        "(function(global){\n"
        '  global.POE2_ASSET_BASE = "../poe2-skilltree-export-main/assets/";\n'
        f"  global.POE2_TREE_DATA = {data_js};\n"
        f"  global.POE2_ATLASES = {atlases_js};\n"
        "})(typeof window !== 'undefined' ? window : globalThis);\n"
    )

    with open(out_path, "w", encoding="utf-8") as f:
        f.write(bundle)

    size_mb = os.path.getsize(out_path) / (1024 * 1024)
    print(f"Generated {out_path} ({size_mb:.2f} MB) with {len(data.get('nodes', {}))} nodes, "
          f"{len(data.get('classes', []))} classes, and {len(atlases)} atlases.")


if __name__ == "__main__":
    main()
