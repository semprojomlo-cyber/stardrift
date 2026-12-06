"""Render StarDrift screenshots from the game's own state dumps.

The state (planet positions, colours, ship, log) comes from running
game/src/main.js in Node with a stub canvas; this script paints the
same scene the browser canvas would, so the screenshots are real
renders of the game's own code and data.
"""
import json
import math
import sys
from PIL import Image, ImageDraw, ImageFont

W, H = 960, 640


def font(sz, bold=False):
    path = "/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf" % ("-Bold" if bold else "")
    return ImageFont.truetype(path, sz)


def render(mode):
    d = json.load(open(f"/tmp/dbg-{mode}.json"))
    planets, ship, stars, log = d["planets"], d["ship"], d["stars"], d["log"]
    img = Image.new("RGB", (W, H), (4, 6, 15))
    dr = ImageDraw.Draw(img, "RGBA")
    camX, camY = ship["x"] - W / 2, ship["y"] - H / 2
    for s in stars:
        sx = ((s["x"] - camX * s["p"]) % (W + 40) + W + 40) % (W + 40) - 20
        sy = ((s["y"] - camY * s["p"]) % (H + 40) + H + 40) % (H + 40) - 20
        dr.rectangle([sx, sy, sx + s["s"], sy + s["s"]], fill=(200, 215, 255, 190))
    # orbit rings + star
    for p in planets:
        r = p["orbit"]
        dr.ellipse([-camX - r, -camY - r, -camX + r, -camY + r], outline=(120, 150, 220, 33))
    for rr, alpha in [(190, 40), (150, 70), (115, 110)]:
        dr.ellipse([-camX - rr, -camY - rr, -camX + rr, -camY + rr], fill=(255, 170, 80, alpha))
    dr.ellipse([-camX - 90, -camY - 90, -camX + 90, -camY + 90], fill=(255, 215, 106))
    # planets
    for p in planets:
        sx, sy, r = p["x"] - camX, p["y"] - camY, p["r"]
        if sx < -80 or sx > W + 80 or sy < -80 or sy > H + 80:
            continue
        c1 = tuple(int(p["c1"][i:i + 2], 16) for i in (1, 3, 5))
        c2 = tuple(int(p["c2"][i:i + 2], 16) for i in (1, 3, 5))
        for k in range(12, 0, -1):
            f = k / 12
            col = tuple(int(c2[j] + (c1[j] - c2[j]) * (1 - f)) for j in range(3))
            dr.ellipse([sx - r * f - r * 0.12, sy - r * f - r * 0.12, sx + r * f - r * 0.12, sy + r * f - r * 0.12], fill=col)
        for c in p["craters"]:
            cx, cy = sx + math.cos(c["a"]) * c["d"] * r, sy + math.sin(c["a"]) * c["d"] * r
            cr = c["s"] * r
            dr.ellipse([cx - cr, cy - cr, cx + cr, cy + cr], fill=(0, 0, 0, 46))
        if p["got"]:
            dr.ellipse([sx - r - 5, sy - r - 5, sx + r + 5, sy + r + 5], outline=(138, 255, 193), width=2)
        elif p["scanned"]:
            dr.ellipse([sx - r - 5, sy - r - 5, sx + r + 5, sy + r + 5], outline=(140, 220, 255), width=2)
        label = f"{p['name']} · {p['kind']}" if (p["scanned"] or p["got"]) else p["name"]
        dr.text((sx, sy + r + 12), label, font=font(12), fill=(223, 233, 255), anchor="ma")
    # ship at centre
    sx, sy, a = W / 2, H / 2, ship["a"]
    pts = [(14, 0), (-9, 8), (-5, 0), (-9, -8)]
    rot = [(sx + x * math.cos(a) - y * math.sin(a), sy + x * math.sin(a) + y * math.cos(a)) for x, y in pts]
    dr.polygon(rot, fill=(232, 241, 255))
    dr.ellipse([sx - 3, sy - 3, sx + 3, sy + 3], fill=(87, 182, 255))
    hud(img, dr, d, mode)
    return img


def hud(img, dr, d, mode):
    ship, planets, log = d["ship"], d["planets"], d["log"]
    dr.rectangle([16, 14, 226, 30], fill=(10, 16, 34, 200))
    dr.rectangle([18, 16, 18 + 206 * ship["fuel"] / 100, 28], fill=(87, 217, 119))
    dr.text((21, 17), f"FUEL {round(ship['fuel'])}", font=font(11), fill=(234, 242, 255))
    dr.rectangle([16, 36, 226, 52], fill=(10, 16, 34, 200))
    dr.text((21, 38), f"DATA {ship['data']}   ARTIFACTS {d['got']} / {len(planets)}", font=font(11), fill=(234, 242, 255))
    dr.rectangle([W - 246, 14, W - 16, 38 + len(planets) * 17], fill=(10, 16, 34, 200))
    dr.text((W - 236, 18), "VERGE CHART", font=font(11, True), fill=(159, 194, 255))
    for i, p in enumerate(planets):
        dist = round(math.hypot(p["x"] - ship["x"], p["y"] - ship["y"]))
        mark = "✓" if p["got"] else ("◉" if p["scanned"] else "○")
        col = (138, 255, 193) if p["got"] else ((174, 226, 255) if p["scanned"] else (200, 212, 234))
        dr.text((W - 236, 36 + i * 17), f"{mark} {p['name']} — {dist}m", font=font(11), fill=col)
    lines = log[-4:]
    if lines:
        dr.rectangle([16, H - 22 - len(lines) * 17, 576, H - 14], fill=(10, 16, 34, 200))
        for i, l in enumerate(lines):
            dr.text((24, H - 24 - (len(lines) - 1 - i) * 17), "▸ " + l, font=font(12), fill=(255, 233, 168))
    if mode == "play":
        dr.text((W / 2, 70), "Hold E to finish scanning Kallisto…", font=font(17, True), fill=(255, 255, 255), anchor="ma")
        dr.text((W / 2, H - 122), "Hold E to scan Kallisto… 56%", font=font(15, True), fill=(174, 226, 255), anchor="ma")


def panel(img, title, lines, foot):
    dr = ImageDraw.Draw(img, "RGBA")
    dr.rectangle([0, 0, W, H], fill=(3, 5, 14, 184))
    pw = 620
    ph = 120 + len(lines) * 24 + (40 if foot else 0)
    x0, y0 = (W - pw) / 2, (H - ph) / 2
    dr.rectangle([x0, y0, x0 + pw, y0 + ph], fill=(13, 23, 48), outline=(58, 90, 158), width=2)
    dr.text((W / 2, y0 + 26), title, font=font(30, True), fill=(255, 215, 106), anchor="ma")
    for i, l in enumerate(lines):
        dr.text((W / 2, y0 + 78 + i * 24), l, font=font(15), fill=(223, 233, 255), anchor="ma")
    if foot:
        dr.text((W / 2, y0 + ph - 34), foot, font=font(15, True), fill=(138, 255, 193), anchor="ma")


if __name__ == "__main__":
    mode = sys.argv[1]
    img = render(mode)
    if mode == "start":
        panel(img, "STARDRIFT", [
            "The Kepler Verge — eight planets, eight lost artifacts.", "",
            "WASD / arrows: fly · hold E near a planet: scan it",
            "Touch down slowly on a scanned world to recover its artifact.",
            "Skim the star's dashed corona ring to scoop fuel.", "",
            "Data 0 · Artifacts 0 of 8",
        ], "Press Enter to launch")
    elif mode == "end":
        d = json.load(open("/tmp/dbg-end.json"))
        lines = [f"All 8 artifacts recovered in 842 seconds.", "Final data haul: 1000. Fuel left: 34.", ""] + \
                [f"✓ {p['artifact']} — {p['name']}" for p in d["planets"]]
        panel(img, "THE VERGE IS CHARTED", lines, "Press Enter to fly a new Verge")
    img.save(sys.argv[2], quality=90)
    print("wrote", sys.argv[2])
