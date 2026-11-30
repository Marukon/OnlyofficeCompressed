from pathlib import Path
import argparse
import os
import re
import shutil
import subprocess

BASE = Path(__file__).resolve().parents[1]
SW_REGISTRATION = re.compile(r"\+function registerServiceWorker\(\)\{[^\n]*?\}\(\);")
EDITORS = ("documenteditor", "spreadsheeteditor", "presentationeditor", "pdfeditor")

def ignore(directory, names):
    parts = Path(directory).parts
    skipped = {"help", "__MACOSX", ".DS_Store"}
    if "locale" in parts:
        skipped.update(name for name in names
                       if name.endswith(".json") and name.split(".", 1)[0] not in ("en", "zh", "zh-CN", "zh-cn", "zh-TW", "zh-tw"))
    return skipped.intersection(names)

def prepare(source, output):
    font_index = source / "sdkjs/common/AllFonts.js"
    if not font_index.is_file() or not (source / "fonts/000").is_file():
        raise SystemExit("先用官方 allfontsgen 生成 AllFonts.js 和 fonts/。")
    output.mkdir(parents=True, exist_ok=False)

    apps = source / "web-apps/apps"
    for editor in ("api", "common", *EDITORS):
        shutil.copytree(apps / editor, output / "web-apps/apps" / editor, ignore=ignore)
    shutil.copytree(source / "web-apps/vendor", output / "web-apps/vendor", ignore=ignore)

    for part in ("cell", "common", "pdf", "slide", "word"):
        shutil.copytree(source / "sdkjs" / part, output / "sdkjs" / part)
    shutil.copytree(source / "fonts", output / "fonts")
    shutil.copy2(source / "LICENSE.txt", output / "LICENSE.txt")
    shutil.copytree(source / "license", output / "license")
    for family in (source / "core-fonts").iterdir():
        if not family.is_dir():
            continue
        for notice in family.rglob("LICENSE*"):
            if notice.is_file():
                target = output / "licenses/fonts" / notice.relative_to(source / "core-fonts")
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(notice, target)
    shutil.copy2(BASE / "themes.json", output / "themes.json")

    for editor in (*EDITORS, "api", "common"):
        for item in (output / "web-apps/apps" / editor).rglob("*.html"):
            data = item.read_text(encoding="utf-8")
            revised, count = SW_REGISTRATION.subn("", data)
            revised = revised.replace("navigator.serviceWorker.register(serviceWorkerPath)",
                                      "Promise.reject(new Error('Static editor: service worker disabled'))")
            if count or revised != data:
                item.write_text(revised, encoding="utf-8")
    api = Path("web-apps/apps/api/documents")
    input_api = source / api / "api.js.tpl"
    fallback = shutil.which("esbuild")
    esbuild = os.environ.get("ESBUILD_BINARY_PATH") or fallback
    if not esbuild:
        raise SystemExit("请将 esbuild 加入 PATH，或设置 ESBUILD_BINARY_PATH。")
    # API 以当前脚本的同源版本目录定位编辑器；保留官方模板中禁用自动追加版本的分支。
    minified = subprocess.run([esbuild, "--loader=js", "--minify", "--legal-comments=inline"],
                              input=input_api.read_bytes(), capture_output=True, check=True)
    (output / api / "api.js").write_bytes(minified.stdout)

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path, help="解包并生成字体及主题后的官方 documentserver 目录")
    parser.add_argument("output", type=Path, help="尚不存在的版本目录")
    args = parser.parse_args()
    prepare(args.source.resolve(), args.output.resolve())
