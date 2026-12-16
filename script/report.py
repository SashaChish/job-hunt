"""Turn a day's result file into a PDF that is quicker to read than the markdown.

The markdown stays the record; the PDF is rendered from it with headless Chrome, the same way the cover letter is.
"""
import html
import re
import subprocess
import tempfile
from pathlib import Path

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
CHROME_TIMEOUT_SECONDS = 120
LINK = re.compile(r"\[([^\]]+)\]\(([^)\s]+)\)")
TABLE_SEPARATOR = re.compile(r"^\|[-| ]+\|$")
HEADING = re.compile(r"^(#{1,2})\s+(.*)$")
# Words joined by hyphens and amounts with thin spaces stay on one line: Chrome otherwise breaks them there.
NO_BREAK = re.compile(r"(\b\w+(?:-\w+)+\b|\b\d{1,3}(?: \d{3})+\b)")
MATCH_COLUMNS = ["board", "salary", "title", "company", "mode", "match", "notes", "link"]
DROP_COLUMNS = ["board", "title", "company", "salary", "reason"]

STYLE = """
  @page { size: A4; margin: 13mm 12mm; }
  html, body { margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10pt; color: #111; }
  h1 { font-size: 16pt; margin: 0 0 8pt; }
  h2 { font-size: 12pt; margin: 14pt 0 6pt; padding-bottom: 2pt; border-bottom: 0.8pt solid #111; }
  h2:first-of-type { margin-top: 0; }
  p { margin: 4pt 0; }
  .meta { color: #333; font-size: 9pt; break-before: avoid; }
  .warning { color: #8a1f1f; }
  .role { border: 0.6pt solid #c4c4c4; border-left: 3pt solid #111; padding: 5pt 8pt 5pt 7pt; margin: 0 0 6pt; break-inside: avoid; }
  .role-head { display: flex; align-items: baseline; gap: 6pt; }
  .role-head .title { font-weight: bold; font-size: 10.5pt; hyphens: none; }
  .role-head .company { color: #444; }
  .role-head .links { margin-left: auto; white-space: nowrap; font-size: 9pt; }
  .facts { margin-top: 2pt; font-size: 9pt; line-height: 1.55; color: #222; }
  .facts > span + span::before { content: " · "; color: #888; }
  a { color: #0b57d0; text-decoration: none; }
  .nw { white-space: nowrap; }
  table { border-collapse: collapse; width: 100%; font-size: 8.5pt; }
  th { text-align: left; border-bottom: 0.8pt solid #111; padding: 2pt 6pt 3pt 0; }
  td { border-bottom: 0.4pt solid #ddd; padding: 2.5pt 6pt 2.5pt 0; vertical-align: top; }
  tr { break-inside: avoid; }
  th:nth-child(1), td:nth-child(1) { width: 8%; }
  th:nth-child(2), td:nth-child(2) { width: 34%; }
  th:nth-child(3), td:nth-child(3) { width: 18%; }
  th:nth-child(4), td:nth-child(4) { width: 20%; }
  table.boards { font-size: 9pt; }
  table.boards th:nth-child(1), table.boards td:nth-child(1) { width: 18%; }
  table.boards th:nth-child(2), table.boards td:nth-child(2) { width: 16%; }
  table.boards th:nth-child(3), table.boards td:nth-child(3) { width: 14%; }
  table.boards th:nth-child(4), table.boards td:nth-child(4) { width: 52%; }
"""


def inline(text):
    """Markdown links become clickable links and everything else is escaped."""
    pieces, position = [], 0
    for match in LINK.finditer(text):
        pieces.append(keep_together(html.escape(text[position:match.start()])))
        pieces.append(f'<a href="{html.escape(match.group(2))}">{html.escape(match.group(1))}</a>')
        position = match.end()
    pieces.append(keep_together(html.escape(text[position:])))
    return "".join(pieces)


def keep_together(escaped_text):
    return NO_BREAK.sub(r'<span class="nw">\1</span>', escaped_text)


def parse(markdown):
    """The blocks of a result file: headings, tables (header and rows) and single-line notes."""
    blocks, lines, index = [], markdown.splitlines(), 0
    while index < len(lines):
        line = lines[index].strip()
        if line.startswith("|"):
            rows = []
            while index < len(lines) and lines[index].strip().startswith("|"):
                row = lines[index].strip()
                if not TABLE_SEPARATOR.match(row):
                    rows.append([cell.strip() for cell in row.strip("|").split("|")])
                index += 1
            blocks.append(("table", rows[0], rows[1:]))
            continue
        if line:
            heading = HEADING.match(line)
            if heading:
                blocks.append(("heading", len(heading.group(1)), heading.group(2)))
            else:
                blocks.append(("note", line.strip("_")))
        index += 1
    return blocks


def match_card(cells):
    role = dict(zip(MATCH_COLUMNS, cells + [""] * (len(MATCH_COLUMNS) - len(cells))))
    notes = f'<span>{inline(role["notes"])}</span>' if role["notes"] else ""
    return (
        '<div class="role"><div class="role-head">'
        f'<span class="title">{inline(role["title"])}</span><span class="company">{inline(role["company"])}</span>'
        f'<span class="links">{inline(role["link"])}</span></div>'
        f'<div class="facts"><span>{inline(role["board"])}</span><span>{inline(role["mode"])}</span>'
        f'<span>{inline(role["salary"])}</span>{notes}<span>CV match {inline(role["match"])}</span></div></div>'
    )


def drop_table(header, rows, kind=""):
    head = "".join(f"<th>{inline(cell)}</th>" for cell in header)
    body = "".join(
        "<tr>" + "".join(f"<td>{inline(cell)}</td>" for cell in row + [""] * (len(DROP_COLUMNS) - len(row))) + "</tr>"
        for row in rows
    )
    return f'<table class="{kind}"><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>' if kind else f"<table><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>"


def render(markdown):
    blocks, parts, titled = parse(markdown), [], False
    for block in blocks:
        if block[0] == "heading":
            level = 1 if block[1] == 1 and not titled else 2
            titled = titled or block[1] == 1
            parts.append(f"<h{level}>{inline(block[2])}</h{level}>")
        elif block[0] == "table" and "CV match" in block[1]:
            parts.extend(match_card(row) for row in block[2])
        elif block[0] == "table":
            parts.append(drop_table(block[1], block[2], "boards" if "Listings read" in block[1] else ""))
        else:
            kind = "warning" if block[1].startswith(("Board warnings", "Could not read")) else "meta"
            parts.append(f'<p class="{kind}">{inline(block[1])}</p>')
    return f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Daily shortlist</title><style>{STYLE}</style></head><body>{"".join(parts)}</body></html>'


def write_pdf(markdown, pdf_path):
    """Write the PDF for one result file; False when Chrome is missing or fails, so the search run still finishes."""
    if not Path(CHROME).exists():
        return False
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "shortlist.html"
        source.write_text(render(markdown), encoding="utf-8")
        result = subprocess.run(
            [CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--print-to-pdf={pdf_path}", source.as_uri()],
            capture_output=True,
            timeout=CHROME_TIMEOUT_SECONDS,
            check=False,
        )
    return Path(pdf_path).exists()
