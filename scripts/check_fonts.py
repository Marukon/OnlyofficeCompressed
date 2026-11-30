from pathlib import Path
import argparse
import json
import re

BASE = Path(__file__).resolve().parents[1]

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("root", type=Path, nargs="?", default=BASE, help="包含版本目录的发布根目录")
    args = parser.parse_args()
    cfg = (BASE / "assets/js/release.js").read_text(encoding="utf-8")
    release = re.search(r"DOCS_API = '\./(v[\d.]+)/", cfg)
    if not release:
        raise SystemExit("无法确定 ONLYOFFICE 版本。")
    runtime = args.root / release[1]
    catalog = (runtime / "sdkjs/common/AllFonts.js").read_text(encoding="utf-8")
    files = re.search(r'window\["__fonts_files"\]\s*=\s*(\[.*?\]);', catalog, re.S)
    if not files:
        raise SystemExit("字体索引缺少 __fonts_files。")
    ids = json.loads(files[1])
    if not ids or not all(isinstance(i, str) and re.fullmatch(r"\d+", i) for i in ids):
        raise SystemExit("字体索引为空或含有无效编号。")
    missing = [i for i in ids if not (runtime / "fonts" / i).is_file()]
    if missing:
        raise SystemExit("缺少本地字体：" + ", ".join(missing))
    print(f"{len(ids)} 个索引字体文件均位于本站。")
