# Copyright (c) 2026 Hans Valerie (Yoruxyv)
# SPDX-License-Identifier: AGPL-3.0-only
# Original implementation only. See docs/licensing.md for exclusions.
"""Exercise the CV policy with synthetic documents held entirely in memory."""

import unittest
from io import BytesIO

from pypdf import PdfWriter
from pypdf.actions import JavaScript
from pypdf.annotations import Link
from pypdf.generic import (
    ArrayObject,
    DecodedStreamObject,
    DictionaryObject,
    NameObject,
    NumberObject,
    TextStringObject,
)

from scripts.media.check_cv import InvalidCV, inspect


def document(render_mode=0):
    writer = PdfWriter()
    writer.metadata = {"/Title": "Sample"}
    writer.root_object[NameObject("/Lang")] = TextStringObject("en")
    page = writer.add_blank_page(320, 240)
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    page["/Resources"][NameObject("/Font")] = DictionaryObject({NameObject("/F1"): font})
    stream = DecodedStreamObject()
    stream.set_data(f"BT /F1 12 Tf {render_mode} Tr 20 120 Td (Sample) Tj ET".encode())
    page.replace_contents(stream)
    return writer


def serialized(writer):
    output = BytesIO()
    writer.write(output)
    return output.getvalue()


class TestCV(unittest.TestCase):
    def test_readable_untagged_page_with_permitted_links(self):
        writer = document()
        writer.add_annotation(0, Link(rect=(20, 118, 65, 132), url="https://example.org/"))
        writer.add_annotation(0, Link(rect=(20, 90, 65, 104), url="mailto:a@example.org"))
        links = set()
        self.assertIs(inspect(serialized(writer), links), False)  # No structure tree.
        self.assertEqual(links, {"https://example.org/"})

    def test_requires_selectable_text_on_every_page(self):
        writer = document()
        writer.add_blank_page(320, 240)
        with self.assertRaisesRegex(InvalidCV, "selectable text"):
            inspect(serialized(writer))

    def test_rejects_invisible_and_clip_only_text(self):
        for mode in (3, 7):
            with self.subTest(mode=mode), self.assertRaisesRegex(InvalidCV, "invisible"):
                inspect(serialized(document(mode)))

    def test_rejects_invisible_text_in_reusable_page_content(self):
        writer = document()
        page = writer.pages[0]
        form = DecodedStreamObject()
        form.update({
            NameObject("/Type"): NameObject("/XObject"),
            NameObject("/Subtype"): NameObject("/Form"),
            NameObject("/BBox"): ArrayObject(map(NumberObject, (0, 0, 320, 240))),
            NameObject("/Resources"): DictionaryObject(page["/Resources"]),
        })
        form.set_data(b"BT /F1 12 Tf 3 Tr (Private) Tj ET")
        page["/Resources"][NameObject("/XObject")] = DictionaryObject({
            NameObject("/Example"): form,
        })
        content = DecodedStreamObject()
        content.set_data(page.get_contents().get_data() + b"\n/Example Do")
        page.replace_contents(content)
        with self.assertRaisesRegex(InvalidCV, "invisible"):
            inspect(serialized(writer))

    def test_rejects_attachments_and_scripts(self):
        attachment = document()
        attachment.add_attachment("sample.txt", b"sample")
        script = document()
        script.add_open_action(JavaScript("void(0)"))
        for kind, writer in (("attachment", attachment), ("script", script)):
            with self.subTest(kind=kind), self.assertRaises(InvalidCV):
                inspect(serialized(writer))

    def test_rejects_disallowed_link_destinations(self):
        for url in (
            "http://example.org/",
            "https://user@example.org/",
            "mailto:a@example.org?body=sample",
        ):
            writer = document()
            writer.add_annotation(0, Link(rect=(20, 118, 65, 132), url=url))
            with self.subTest(url=url), self.assertRaisesRegex(InvalidCV, "HTTPS"):
                inspect(serialized(writer))

    def test_rejects_hidden_link(self):
        writer = document()
        link = Link(rect=(20, 118, 65, 132), url="https://example.org/")
        link[NameObject("/F")] = NumberObject(2)
        writer.add_annotation(0, link)
        with self.assertRaisesRegex(InvalidCV, "visible link"):
            inspect(serialized(writer))

    def test_rejects_private_properties_and_missing_language(self):
        writer = document()
        writer.add_metadata({"/Author": "Example"})
        with self.assertRaisesRegex(InvalidCV, "document properties"):
            inspect(serialized(writer))
        writer = document()
        del writer.root_object["/Lang"]
        with self.assertRaisesRegex(InvalidCV, "title and language"):
            inspect(serialized(writer))
