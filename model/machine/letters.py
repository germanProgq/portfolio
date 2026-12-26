"""Everything that is engraved, etched or stamped on the machine, on one greyscale sheet: white is cut deepest.
Run with plain Python: letters.py OUT_FOLDER. Next to the sheet it leaves letters.json, which says where each label lies."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT = '/System/Library/Fonts/Supplemental/DIN Alternate Bold.ttf'
"""Pixels per millimetre, drawn four times as large. Every label has this much empty room around it, in mm."""
SCALE, FINE, ROOM = 14, 4, 0.7
WIDTH = 1024

"""name: (text, height of a capital letter in mm)"""
TEXTS = {
    'maker': ('GV', 8.6), 'type': ('3-165', 5.0), 'speed': ('max 3000 min⁻¹', 3.6), 'number': ('No 26117', 3.6),
    'maker-rim': ('GV', 11.0), 'type-rim': ('3-165', 5.6), 'one': ('1', 5.6), 'two': ('2', 5.6), 'three': ('3', 5.6),
    'holder': ('GV-R 2020 T36', 2.1), 'post': ('GV 20', 5.0), 'nut': ('ER16', 2.4), 'spindle': ('GV 42   24 000 min⁻¹', 3.6),
    'centre': ('GV   MT4   60°   max 5000 min⁻¹', 3.4)
}


def text(words, tall):
    big = ImageFont.truetype(FONT, 400)
    top, low = big.getbbox('H')[1], big.getbbox('H')[3]
    font = ImageFont.truetype(FONT, 400 * tall * SCALE * FINE / (low - top))
    raised = ImageFont.truetype(FONT, font.size * 0.62)
    parts = [(p, raised if set(p) <= set('⁻¹') else font) for p in split(words)]
    wide = sum(f.getlength(plain(p)) for p, f in parts)
    room = ROOM * SCALE * FINE
    capital = font.getbbox('H')
    sheet = Image.new('L', (int(wide + 2 * room), int(capital[3] - capital[1] + 2 * room + 0.25 * font.size)), 0)
    pen, x = ImageDraw.Draw(sheet), room
    for p, f in parts:
        y = room - capital[1] if f is font else room - f.getbbox('H')[1] - 0.05 * font.size
        pen.text((x, y), plain(p), 255, font=f)
        x += f.getlength(plain(p))
    return sheet


def split(words):
    head, mark, tail = words.partition('⁻¹')
    return [p for p in (head, mark, tail) if p]


def plain(words):
    return words.replace('⁻¹', '-1')


def scale_of(length=110):
    """The millimetre scale on the quill, read from its front end."""
    unit = SCALE * FINE
    sheet = Image.new('L', (int((length + 2) * unit), int(11 * unit)), 0)
    pen, font = ImageDraw.Draw(sheet), ImageFont.truetype(FONT, 3.9 * unit)
    for mm in range(length + 1):
        long = 6.2 if mm % 10 == 0 else 4.6 if mm % 5 == 0 else 3.2
        x = (mm + 1) * unit
        pen.rectangle((x - 0.09 * unit, 0.6 * unit, x + 0.09 * unit, (0.6 + long) * unit), fill=255)
        if mm % 10 == 0 and mm < length:
            pen.text((x + 0.5 * unit, 3.2 * unit), str(mm), 255, font=font)
    return sheet


def arrow():
    unit = SCALE * FINE
    sheet = Image.new('L', (int(5 * unit), int(5 * unit)), 0)
    ImageDraw.Draw(sheet).polygon([(2.5 * unit, 0.8 * unit), (4.1 * unit, 4 * unit), (0.9 * unit, 4 * unit)], fill=255)
    return sheet


def main(out):
    labels = {name: text(*what) for name, what in TEXTS.items()} | {'arrow': arrow()}
    small = {name: s.resize((s.width // FINE, s.height // FINE), Image.LANCZOS) for name, s in labels.items()}
    ruler = scale_of()
    # The scale is long and coarse, so it gets fewer pixels.
    small['ruler'] = ruler.resize((WIDTH - 4, round(ruler.height * (WIDTH - 4) / ruler.width)), Image.LANCZOS)
    spots, x, y, row = {}, 2, 2, 0
    for name, s in sorted(small.items(), key=lambda pair: -pair[1].height):
        if x + s.width > WIDTH - 2:
            x, y, row = 2, y + row + 3, 0
        spots[name] = [x, y, s.width, s.height]
        x, row = x + s.width + 3, max(row, s.height)
    tall = (y + row + 5) // 4 * 4
    sheet = Image.new('L', (WIDTH, tall), 0)
    for name, (x, y, _, _) in spots.items():
        sheet.paste(small[name], (x, y))
    sheet.filter(ImageFilter.GaussianBlur(0.6)).save(out / 'letters.webp', quality=88, method=6)
    millimetres = {name: [s.width / FINE / SCALE, s.height / FINE / SCALE] for name, s in labels.items()} | {'ruler': [112, 11]}
    (out / 'letters.json').write_text(json.dumps({'size': [WIDTH, tall], 'spots': spots, 'mm': millimetres}))


main(Path(sys.argv[1]))
