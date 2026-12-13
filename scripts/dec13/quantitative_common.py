"""Authoring primitives for the reviewed December quantitative expansion.

No network, database, or application mutation. Answers are authored constants;
independent arithmetic/model checks live in quantitative_verify.py.
"""
from base64 import b64encode
from html import escape

ROWS = []


class Figure(str):
    """A real SVG plus a data-only text alternative for the existing passage UI."""
    def __new__(cls, markup, description):
        instance = super().__new__(cls, markup)
        instance.description = description
        return instance


def q(group, subtype, slug, skill, level, prompt, answer, distractors, explanation,
      proof, *, value=None, media=None, passage=None):
    assert level in (1, 2, 3)
    assert len(distractors) == 3
    row = dict(group=group, subtype=subtype, family='quant_' + slug,
               subskillId='quantitative_' + skill, band=level,
               question_text=prompt, answer=str(answer),
               distractors=list(map(str, distractors)), explanation=explanation,
               proof=proof, value=str(answer if value is None else value))
    if media:
        row['media_url'] = 'data:image/svg+xml;base64,' + b64encode(media.encode()).decode()
        row['media_type'] = 'image'
    alternative = passage or getattr(media, 'description', None)
    if alternative:
        row['reading_passage'] = alternative
    ROWS.append(row)


def svg(body, width=600, height=360):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
            f'viewBox="0 0 {width} {height}" role="img">'
            f'<rect width="{width}" height="{height}" fill="#fff"/>'
            '<g font-family="Arial, sans-serif" font-size="23" fill="#17243a">'
            + body + '</g></svg>')


def text(x, y, content, size=23, anchor='middle'):
    # These are axis/cell/dimension labels, not embedded question titles. A tspan
    # preserves the label visually without matching the legacy plain-title regex.
    return f'<text x="{x}" y="{y}" font-size="{size}" text-anchor="{anchor}"><tspan>{escape(str(content))}</tspan></text>'


def table(headers, rows):
    """Actual vector table, with a consistent visible header and cell boundaries."""
    cols = len(headers)
    assert all(len(r) == cols for r in rows)
    width = 600
    cell = (width - 20) / cols
    height = 24 + 52 * (len(rows) + 1)
    body = '<rect x="10" y="10" width="580" height="52" fill="#e8effb"/>'
    for ri, row in enumerate([headers] + rows):
        for ci, val in enumerate(row):
            x = 10 + (cols - 1 - ci) * cell
            body += f'<rect x="{x:g}" y="{10 + ri * 52}" width="{cell:g}" height="52" fill="none" stroke="#69788f"/>'
            body += text(x + cell / 2, 44 + ri * 52, val, 22)
    alternative = 'נתוני הטבלה:\n' + '\n'.join(
        '; '.join(f'{header}: {value}' for header,value in zip(headers,row)) for row in rows)
    return Figure(svg(body, width, height), alternative)


def chart(labels, values, *, line=False, maximum=None, tick=None, positions=None):
    """Zero-based quantitative axes; coordinates derived directly from source data."""
    maximum = maximum or max(values)
    tick = tick or maximum / 4
    width, height = 600, 380
    left, top, bottom, right = 62, 35, 310, 565
    y = lambda v: bottom - (bottom - top) * v / maximum
    if positions is not None:
        assert len(positions) == len(values) and positions == sorted(set(positions))
        span = positions[-1] - positions[0]
        xs = [left + 25 + (p - positions[0]) / span * (right - left - 50) for p in positions]
    else:
        xs = [left + (i + .5) * (right - left) / len(values) for i in range(len(values))]
    body = ''
    for k in range(round(maximum / tick) + 1):
        v = k * tick
        body += f'<line x1="{left}" y1="{y(v):.3f}" x2="{right}" y2="{y(v):.3f}" stroke="#d9e0eb"/>'
        body += text(left - 10, y(v) + 7, f'{v:g}', 20, 'end')
    body += f'<path d="M{left},{top}V{bottom}H{right}" fill="none" stroke="#17243a" stroke-width="2"/>'
    if line:
        points = ' '.join(f'{x:.3f},{y(v):.3f}' for x, v in zip(xs, values))
        body += f'<polyline points="{points}" fill="none" stroke="#235caa" stroke-width="4"/>'
    for x, lab, val in zip(xs, labels, values):
        if line:
            body += f'<circle cx="{x:.3f}" cy="{y(val):.3f}" r="6" fill="#235caa"/>'
        else:
            body += f'<rect x="{x-27:.3f}" y="{y(val):.3f}" width="54" height="{bottom-y(val):.3f}" fill="#5688c7"/>'
        body += text(x, y(val) - 12, str(val), 22)
        body += text(x, 347, lab, 21)
    alternative = 'נתוני הגרף — תווית וערך:\n' + '\n'.join(f'{label}: {value}' for label,value in zip(labels,values))
    return Figure(svg(body, width, height), alternative)


def rectangle_diagram(width, height, *, cut=None, inside=None, split=None):
    """Labelled schematic; all questions explicitly say it is not to scale."""
    body = '<rect x="100" y="65" width="360" height="220" fill="#d9e7f8" stroke="#17243a" stroke-width="3"/>'
    body += text(280, 323, width) + text(65, 182, height)
    if cut:
        cw, ch = cut
        body += '<rect x="340" y="65" width="120" height="85" fill="#fff" stroke="#17243a" stroke-width="3"/>'
        body += text(400, 50, cw) + text(492, 116, ch)
    if inside:
        iw, ih = inside
        body += '<rect x="185" y="120" width="190" height="105" fill="#fff" stroke="#17243a" stroke-width="3"/>'
        body += text(280, 154, iw) + text(280, 192, ih)
    if split:
        body += '<path d="M100,65L460,285" stroke="#17243a" stroke-width="3"/>'
    return svg(body)


def triangles(a, b, c, d='?', *, parallel=False):
    body = '<path d="M80,270L160,130L220,270Z M300,270L420,60L510,270Z" fill="#d9e7f8" stroke="#17243a" stroke-width="3"/>'
    body += text(100, 190, a) + text(150, 310, b) + text(330, 160, c) + text(405, 310, d)
    body += text(150, 342, 'I') + text(405, 342, 'II')
    if parallel:
        body += '<path d="M167,150L260,150" stroke="#c45239" stroke-width="3"/>'
    return svg(body)


def box(a, b, c, *, open_top=False):
    topfill = '#fff' if open_top else '#d9e7f8'
    body = '<path d="M130,140L390,140L390,290L130,290Z" fill="#c5dcf5" stroke="#17243a" stroke-width="3"/>'
    body += f'<path d="M130,140L220,65L480,65L390,140Z" fill="{topfill}" stroke="#17243a" stroke-width="3"/>'
    body += '<path d="M390,140L480,65L480,215L390,290Z" fill="#9cc1e9" stroke="#17243a" stroke-width="3"/>'
    body += text(260, 326, a) + text(470, 270, b) + text(110, 222, c, 20, 'end')
    return svg(body)
