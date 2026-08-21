"""Markdown → .docx for the viewer (Word-friendly export)."""

from __future__ import annotations

import io
import re
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup, NavigableString, Tag
from docx import Document
from docx.enum.text import WD_BREAK, WD_LINE_SPACING
from docx.oxml.ns import qn
from docx.shared import Inches, Mm, Pt, RGBColor
import markdown as md_lib

DOCX_MIME = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)
MAX_MD_BYTES = 8_000_000
MAX_IMAGE_BYTES = 8_000_000
MAX_IMAGE_WIDTH = Inches(6.1)
SKIP_IMG_RE = re.compile(r"ai-sparkle\.svg$|\.svg$", re.I)


def _require_deps() -> str | None:
    try:
        import bs4  # noqa: F401
        import docx  # noqa: F401
        import markdown  # noqa: F401
    except ImportError as exc:
        return (
            "Falta una dependencia para exportar a Word "
            f"({exc.name}). En esta máquina: pip install python-docx markdown beautifulsoup4"
        )
    return None


def _classes(el: Tag) -> set[str]:
    raw = el.get("class") or []
    if isinstance(raw, str):
        return {raw}
    return {str(c) for c in raw}


def _md_to_html(text: str) -> str:
    return md_lib.markdown(
        text,
        extensions=["tables", "fenced_code", "sane_lists", "nl2br"],
        output_format="html",
    )


def _set_run_font(run, *, name: str = "Calibri", size: Pt | None = None) -> None:
    run.font.name = name
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.get_or_add_rFonts()
    rfonts.set(qn("w:eastAsia"), name)
    if size is not None:
        run.font.size = size


def _setup_doc(title: str) -> Document:
    doc = Document()
    section = doc.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.left_margin = Mm(18)
    section.right_margin = Mm(18)
    section.top_margin = Mm(22)
    section.bottom_margin = Mm(22)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)
    normal.font.color.rgb = RGBColor(0x11, 0x11, 0x11)
    rpr = normal.element.get_or_add_rPr()
    rfonts = rpr.get_or_add_rFonts()
    rfonts.set(qn("w:ascii"), "Calibri")
    rfonts.set(qn("w:hAnsi"), "Calibri")
    rfonts.set(qn("w:eastAsia"), "Calibri")
    pf = normal.paragraph_format
    pf.space_after = Pt(8)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = 1.15

    if title:
        doc.core_properties.title = title
    return doc


def _add_inlines(paragraph, node, *, bold: bool = False, italic: bool = False, code: bool = False) -> None:
    if isinstance(node, NavigableString):
        text = str(node).replace("\xa0", " ")
        if not text:
            return
        run = paragraph.add_run(text)
        run.bold = bold or None
        run.italic = italic or None
        if code:
            _set_run_font(run, name="Consolas", size=Pt(10))
        return
    if not isinstance(node, Tag):
        return
    name = (node.name or "").lower()
    if name in {"strong", "b"}:
        for child in node.children:
            _add_inlines(paragraph, child, bold=True, italic=italic, code=code)
        return
    if name in {"em", "i"}:
        for child in node.children:
            _add_inlines(paragraph, child, bold=bold, italic=True, code=code)
        return
    if name in {"code", "kbd"}:
        for child in node.children:
            _add_inlines(paragraph, child, bold=bold, italic=italic, code=True)
        return
    if name == "br":
        paragraph.add_run().add_break()
        return
    if name == "a":
        for child in node.children:
            _add_inlines(paragraph, child, bold=bold, italic=italic, code=code)
        return
    if name == "img":
        return
    for child in node.children:
        _add_inlines(paragraph, child, bold=bold, italic=italic, code=code)


def _quote_format(paragraph) -> None:
    paragraph.paragraph_format.left_indent = Mm(12)
    paragraph.paragraph_format.space_before = Pt(4)
    paragraph.paragraph_format.space_after = Pt(4)


def _add_image(doc: Document, src: str, base_dir: Path | None) -> None:
    if not src or SKIP_IMG_RE.search(src):
        return
    if src.startswith(("http://", "https://", "data:")):
        return
    if base_dir is None:
        return
    rel = src.split("?", 1)[0].split("#", 1)[0]
    path = (base_dir / rel).resolve()
    try:
        path.relative_to(base_dir.resolve())
    except ValueError:
        return
    if not path.is_file():
        return
    try:
        size = path.stat().st_size
    except OSError:
        return
    if size <= 0 or size > MAX_IMAGE_BYTES:
        return
    try:
        doc.add_picture(str(path), width=MAX_IMAGE_WIDTH)
    except Exception:
        return


def _fill_cell(cell, td: Tag) -> None:
    cell.text = ""
    p = cell.paragraphs[0]
    blocks = [c for c in td.children if isinstance(c, Tag) and c.name in {"p", "ul", "ol"}]
    if not blocks:
        _add_inlines(p, td)
        return
    first = True
    for block in td.children:
        if isinstance(block, NavigableString):
            text = str(block).strip()
            if text:
                target = p if first else cell.add_paragraph()
                first = False
                target.add_run(text)
            continue
        if not isinstance(block, Tag):
            continue
        target = p if first else cell.add_paragraph()
        first = False
        _add_inlines(target, block)


def _add_table(doc: Document, table_el: Tag) -> None:
    rows: list[Tag] = []
    for row in table_el.find_all("tr"):
        rows.append(row)
    if not rows:
        return
    cols = max(len(r.find_all(["th", "td"])) for r in rows)
    if cols == 0:
        return
    table = doc.add_table(rows=len(rows), cols=cols)
    table.style = "Table Grid"
    table.autofit = True
    for i, row in enumerate(rows):
        cells = row.find_all(["th", "td"])
        for j in range(cols):
            if j >= len(cells):
                continue
            td = cells[j]
            _fill_cell(table.rows[i].cells[j], td)
            if td.name == "th" or i == 0:
                for paragraph in table.rows[i].cells[j].paragraphs:
                    for run in paragraph.runs:
                        run.bold = True


def _add_list(doc: Document, el: Tag, *, numbered: bool, level: int = 0) -> None:
    style = "List Number" if numbered else "List Bullet"
    for li in el.find_all("li", recursive=False):
        nested = []
        rest = []
        for child in li.children:
            if isinstance(child, Tag) and child.name in {"ul", "ol"}:
                nested.append(child)
            else:
                rest.append(child)
        p = doc.add_paragraph(style=style)
        if level:
            p.paragraph_format.left_indent = Mm(12 + 8 * level)
        for child in rest:
            _add_inlines(p, child)
        for child in nested:
            _add_list(
                doc,
                child,
                numbered=child.name == "ol",
                level=level + 1,
            )


def _walk(doc: Document, el: Tag, *, base_dir: Path | None, in_quote: bool = False) -> None:
    name = (el.name or "").lower()
    classes = _classes(el)

    if name == "p" and "ocr-page" in classes:
        return
    if "page-break" in classes:
        p = doc.add_paragraph()
        p.add_run().add_break(WD_BREAK.PAGE)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.space_before = Pt(0)
        return
    if name in {"h1", "h2", "h3", "h4", "h5", "h6"}:
        level = int(name[1])
        p = doc.add_paragraph(style=f"Heading {level}")
        _add_inlines(p, el)
        return
    if name == "p":
        imgs = [c for c in el.children if isinstance(c, Tag) and c.name == "img"]
        textish = el.get_text(strip=True)
        if imgs and not textish:
            for img in imgs:
                _add_image(doc, str(img.get("src") or ""), base_dir)
            return
        p = doc.add_paragraph()
        if in_quote:
            _quote_format(p)
        _add_inlines(p, el)
        return
    if name == "blockquote":
        for child in el.children:
            if isinstance(child, Tag):
                _walk(doc, child, base_dir=base_dir, in_quote=True)
            elif isinstance(child, NavigableString) and str(child).strip():
                p = doc.add_paragraph()
                _quote_format(p)
                p.add_run(str(child).strip()).italic = True
        return
    if name in {"ul", "ol"}:
        _add_list(doc, el, numbered=name == "ol")
        return
    if name == "table":
        _add_table(doc, el)
        return
    if name == "pre":
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Mm(8)
        run = p.add_run(el.get_text())
        _set_run_font(run, name="Consolas", size=Pt(10))
        return
    if name == "hr":
        doc.add_paragraph("—")
        return
    if name == "img":
        _add_image(doc, str(el.get("src") or ""), base_dir)
        return
    if name in {"div", "section", "article", "main", "span", "figure"}:
        for child in el.children:
            if isinstance(child, Tag):
                _walk(doc, child, base_dir=base_dir, in_quote=in_quote)
        return
    for child in el.children:
        if isinstance(child, Tag):
            _walk(doc, child, base_dir=base_dir, in_quote=in_quote)


def markdown_to_docx_bytes(text: str, *, source_path: Path | None = None, title: str = "") -> bytes:
    html = _md_to_html(text or "")
    soup = BeautifulSoup(f"<div id='root'>{html}</div>", "html.parser")
    root = soup.find(id="root")
    first_h = soup.find(["h1", "h2"])
    if not title and first_h:
        title = first_h.get_text(" ", strip=True)
    doc = _setup_doc(title)
    base_dir = source_path.parent if source_path else None
    if root:
        for child in root.children:
            if isinstance(child, Tag):
                _walk(doc, child, base_dir=base_dir)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def export_markdown_file(path: Path) -> dict[str, Any]:
    missing = _require_deps()
    if missing:
        return {"error": missing}
    if not path.is_file() or path.suffix.lower() != ".md":
        return {"error": "solo se exportan archivos Markdown"}
    try:
        size = path.stat().st_size
    except OSError as exc:
        return {"error": str(exc)}
    if size > MAX_MD_BYTES:
        return {"error": f"el Markdown supera {MAX_MD_BYTES} bytes"}
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as exc:
        return {"error": str(exc)}
    stem = path.stem or "documento"
    try:
        data = markdown_to_docx_bytes(text, source_path=path, title=stem.replace("_", " "))
    except Exception as exc:
        return {"error": f"no se pudo armar el .docx: {exc}"}
    return {
        "filename": f"{stem}.docx",
        "bytes": data,
        "mime": DOCX_MIME,
    }
