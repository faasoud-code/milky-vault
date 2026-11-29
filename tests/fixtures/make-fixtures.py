#!/usr/bin/env python3
"""Creates the small sample files the import tests use (a 2-page PDF and a Word file).
Run: python3 tests/fixtures/make-fixtures.py"""
import os, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))

def make_pdf(path, pages):
    objs = []
    kids = []
    font_id = 3
    for i, lines in enumerate(pages):
        content = "BT /F1 14 Tf 72 720 Td 18 TL " + " ".join(f"({l}) Tj T*" for l in lines) + " ET"
        content_id = 4 + i * 2
        page_id = 5 + i * 2
        kids.append(page_id)
        objs.append((content_id, f"<< /Length {len(content)} >>\nstream\n{content}\nendstream"))
        objs.append((page_id, f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 {font_id} 0 R >> >> /Contents {content_id} 0 R >>"))
    objs = [(1, "<< /Type /Catalog /Pages 2 0 R >>"),
            (2, f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>"),
            (3, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")] + objs
    objs.append((99, "<< /Title (Cell Biology Basics) >>"))
    out = b"%PDF-1.4\n"
    offsets = {}
    for num, body in objs:
        offsets[num] = len(out)
        out += f"{num} 0 obj\n{body}\nendobj\n".encode("latin-1")
    xref = len(out)
    nums = sorted(offsets)
    out += f"xref\n0 {nums[-1] + 1}\n0000000000 65535 f \n".encode()
    for n in range(1, nums[-1] + 1):
        out += (f"{offsets[n]:010d} 00000 n \n" if n in offsets else "0000000000 65535 f \n").encode()
    out += f"trailer\n<< /Size {nums[-1] + 1} /Root 1 0 R /Info 99 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
    open(path, "wb").write(out)

def make_docx(path):
    doc = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>The Treaty of Versailles</w:t></w:r></w:p>
<w:p><w:r><w:t>Signed in </w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>1919</w:t></w:r><w:r><w:t xml:space="preserve"> after World War I.</w:t></w:r></w:p>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Country</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Leader</w:t></w:r></w:p></w:tc></w:tr>
<w:tr><w:tc><w:p><w:r><w:t>France</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Clemenceau</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
</w:body></w:document>"""
    styles = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style></w:styles>"""
    types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>"""
    rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>"""
    doc_rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>"""
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", types)
        z.writestr("_rels/.rels", rels)
        z.writestr("word/document.xml", doc)
        z.writestr("word/styles.xml", styles)
        z.writestr("word/_rels/document.xml.rels", doc_rels)

make_pdf(os.path.join(HERE, "cells.pdf"), [
    ["Cells are the basic unit of life.", "Every living thing is made of cells."],
    ["Mitochondria produce energy.", "The nucleus holds the DNA."],
])
make_docx(os.path.join(HERE, "versailles.docx"))
print("fixtures written")
