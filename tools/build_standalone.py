#!/usr/bin/env python3
"""Bundle the game into a single self-contained game.html (CSS, JS and images inlined)."""
import base64, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
html = (root / "index.html").read_text(encoding="utf-8")
css = (root / "css/style.css").read_text(encoding="utf-8")

def b64(p):
    mime = "image/png"
    return f"data:{mime};base64," + base64.b64encode(p.read_bytes()).decode()

# Collect every asset the engine can reference.
assets = {}
for p in sorted((root / "assets").rglob("*.png")):
    assets[str(p.relative_to(root / "assets"))] = b64(p)
assets_js = "const ASSETS = " + repr(assets).replace("'", '"') + ";\nfunction IMG(p){ return ASSETS[p] || ''; }\n"

# engine.js: route every asset path through IMG(...) so it resolves to inline data.
engine = (root / "js/engine.js").read_text(encoding="utf-8")
engine = re.sub(r"assets/([^\"`]+?\.png)", lambda m: "${IMG(`" + m.group(1) + "`)}", engine)

scripts = ["js/i18n.js", "js/data.js", "js/icons.js"]
js_blocks = [assets_js] + [(root / s).read_text(encoding="utf-8") for s in scripts] + [engine]

out = html.replace('<link rel="stylesheet" href="css/style.css" />', f"<style>\n{css}\n</style>")
out = re.sub(r'<script src="js/[^"]+"></script>\s*', "", out)
out = out.replace("</body>", "<script>\n" + "\n;\n".join(js_blocks) + "\n</script>\n</body>")
(root / "game.html").write_text(out, encoding="utf-8")
print("wrote game.html", len(out), "bytes")
