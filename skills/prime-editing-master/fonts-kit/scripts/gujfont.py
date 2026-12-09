#!/usr/bin/env python3
"""Gujarati font style toolkit (ffmpeg + libass, so Gujarati conjuncts shape correctly).

Commands
  list   [--all]                         list fonts (ok + caution only unless --all)
  styles                                 list style presets
  ass    --style NAME                    print the ASS [V4+ Styles] line for a preset
  sheet  --text T --out DIR [--all]      render font contact sheets (PNG, 1080x1920 pages)
  style  --style NAME --text T --out F   render one styled frame (PNG)
         [--bg "#101010" | --bg image.png] [--size N] [--font FILE]
  styles-sheet --text T --out DIR        render every preset (one PNG each)
  fontsdir                               print the bundled fonts folder

Requires ffmpeg with libass on PATH. No Python packages needed.
"""
import argparse, json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, "fonts")
DATA = os.path.join(ROOT, "data")
W, H = 1080, 1920


def load(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return json.load(f)


def fonts(all_=False):
    cat = load("fonts.json")["fonts"]
    return cat if all_ else [f for f in cat if f["status"] in ("ok", "caution")]


def font_by_file(fname):
    for f in load("fonts.json")["fonts"]:
        if f["file"].lower() == fname.lower():
            return f
    sys.exit(f"Unknown font file: {fname} (see: gujfont.py list --all)")


def presets():
    return {s["name"]: s for s in load("styles.json")["styles"]}


def ass_color(hex_, alpha=0):
    """#RRGGBB -> &HAABBGGRR"""
    h = hex_.lstrip("#")
    r, g, b = h[0:2], h[2:4], h[4:6]
    return f"&H{alpha:02X}{b}{g}{r}".upper()


def style_line(s, size=None, font=None):
    f = font_by_file(font or s["font"])
    return ("Style: {n},{fn},{sz},{pc},{sc},{oc},{bc},{b},0,0,0,100,100,{sp},0,{bs},{ol},{sh},{al},60,60,{mv},1").format(
        n=s["name"], fn=f["fullname"], sz=size or s["size"],
        pc=ass_color(s["primary"]), sc=ass_color(s.get("secondary", s["primary"])),
        oc=ass_color(s.get("outline_color", "#000000")),
        bc=ass_color(s.get("back_color", "#000000"), s.get("back_alpha", 128)),
        b=-1 if s.get("bold") else 0, sp=0,  # letter spacing breaks Gujarati shaping in libass
        bs=3 if s.get("box") else 1, ol=s.get("outline", 0), sh=s.get("shadow", 0),
        al=s.get("align", 2), mv=s.get("margin_v", 520))


def ass_doc(styles, events):
    head = ("[Script Info]\nScriptType: v4.00+\nPlayResX: {w}\nPlayResY: {h}\nWrapStyle: 0\n"
            "ScaledBorderAndShadow: yes\n\n[V4+ Styles]\n"
            "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
            "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
            "Alignment, MarginL, MarginR, MarginV, Encoding\n").format(w=W, h=H)
    ev = "\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    ev += "".join(f"Dialogue: 0,0:00:00.00,0:00:05.00,{st},,0,0,0,,{tx}\n" for st, tx in events)
    return head + "\n".join(styles) + "\n" + ev


def esc_filter_path(p):
    p = os.path.abspath(p).replace("\\", "/")
    return p.replace(":", "\\:").replace("'", "\\'")


def render(ass_text, out_png, bg="#101010"):
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg not found on PATH")
    tmp = tempfile.mkdtemp(prefix="gujfont_")
    try:
        ass_path = os.path.join(tmp, "t.ass")
        with open(ass_path, "w", encoding="utf-8-sig") as f:
            f.write(ass_text)
        vf = f"subtitles=filename='{esc_filter_path(ass_path)}':fontsdir='{esc_filter_path(FONTS)}'"
        if bg and os.path.isfile(bg):
            inp = ["-i", bg]
            vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}," + vf
        else:
            inp = ["-f", "lavfi", "-i", f"color=c=0x{(bg or '#101010').lstrip('#')}:s={W}x{H}:d=1"]
        os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
        cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inp, "-vf", vf, "-frames:v", "1", "-update", "1", out_png]
        r = subprocess.run(cmd, capture_output=True, text=True)
        if r.returncode:
            sys.exit("ffmpeg failed:\n" + r.stderr)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    print(out_png)


def cmd_list(a):
    for f in fonts(a.all):
        flag = "" if f["status"] == "ok" else f"  [{f['status'].upper()}]"
        print(f"{f['file']:<32} {f['fullname']:<28} {f['category']:<10} {f['mood']}{flag}")


def cmd_styles(a):
    for s in presets().values():
        print(f"{s['name']:<18} {s['font']:<30} {s['use']}")


def cmd_ass(a):
    s = presets().get(a.style) or sys.exit(f"Unknown style {a.style}")
    print(style_line(s, a.size, a.font))


def cmd_sheet(a):
    lst = fonts(a.all)
    per = 9
    label = "Style: L,Arial,26,&H00AAAAAA,&H00AAAAAA,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1"
    for page in range(0, len(lst), per):
        styles, events = [label], []
        for i, f in enumerate(lst[page:page + per]):
            y = 90 + i * 200
            st = f"F{i}"
            styles.append(f"Style: {st},{f['fullname']},64,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1")
            events.append(("L", f"{{\\pos(60,{y})}}{f['file']}  ·  {f['category']}  ·  {f['mood']}"))
            events.append((st, f"{{\\pos(60,{y + 38})}}{a.text}"))
        render(ass_doc(styles, events), os.path.join(a.out, f"sheet_{page // per + 1:02d}.png"), "#141414")


def cmd_style(a):
    s = presets().get(a.style) or sys.exit(f"Unknown style {a.style}")
    text = a.text.replace("\\n", "\n").replace("\n", "\\N")
    render(ass_doc([style_line(s, a.size, a.font)], [(s["name"], s.get("prefix", "") + text)]), a.out, a.bg or s.get("preview_bg", "#101010"))


def cmd_styles_sheet(a):
    for s in presets().values():
        text = a.text.replace("\\n", "\n").replace("\n", "\\N")
        render(ass_doc([style_line(s)], [(s["name"], s.get("prefix", "") + text)]),
               os.path.join(a.out, f"style_{s['name']}.png"), s.get("preview_bg", "#101010"))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", required=True)
    x = sp.add_parser("list"); x.add_argument("--all", action="store_true"); x.set_defaults(fn=cmd_list)
    x = sp.add_parser("styles"); x.set_defaults(fn=cmd_styles)
    x = sp.add_parser("fontsdir"); x.set_defaults(fn=lambda a: print(FONTS))
    x = sp.add_parser("ass"); x.add_argument("--style", required=True); x.add_argument("--size", type=int); x.add_argument("--font"); x.set_defaults(fn=cmd_ass)
    x = sp.add_parser("sheet"); x.add_argument("--text", default="ગુજરાતી શ્રેષ્ઠ ક્ષેત્ર 2026"); x.add_argument("--out", required=True); x.add_argument("--all", action="store_true"); x.set_defaults(fn=cmd_sheet)
    x = sp.add_parser("style"); x.add_argument("--style", required=True); x.add_argument("--text", required=True); x.add_argument("--out", required=True)
    x.add_argument("--bg"); x.add_argument("--size", type=int); x.add_argument("--font"); x.set_defaults(fn=cmd_style)
    x = sp.add_parser("styles-sheet"); x.add_argument("--text", default="AI થી વીડિયો બનાવો"); x.add_argument("--out", required=True); x.set_defaults(fn=cmd_styles_sheet)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
