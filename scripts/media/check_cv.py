# Copyright (c) 2026 Hans Valerie (Yoruxyv)
# SPDX-License-Identifier: AGPL-3.0-only
# Original implementation only. See docs/licensing.md for exclusions.
"""Read the bounded PDF supplied by check-cv.ts without opening any links."""

import json
import logging
import os
import sys
from io import BytesIO
from urllib.parse import urlsplit

from pypdf import PdfReader
from pypdf.generic import ArrayObject, ContentStream, DictionaryObject, IndirectObject


class InvalidCV(ValueError):
    """Only constant, non-personal diagnostics may reach stdout."""


def check(condition, reason):
    if not condition:
        raise InvalidCV(reason)


def dictionaries(reader):
    # Follow nested actions, including compressed objects and cyclic page trees.
    pending = [reader.trailer]
    visited = set()
    while pending:
        obj = pending.pop()
        if isinstance(obj, IndirectObject):
            key = (obj.idnum, obj.generation)
            if key in visited:
                continue
            visited.add(key)
            obj = obj.get_object()
        if isinstance(obj, DictionaryObject):
            yield obj
            pending.extend(obj.values())
        elif isinstance(obj, ArrayObject):
            pending.extend(obj)


def check_uri(uri):
    address = urlsplit(uri)
    secure = address.scheme == "https" and address.hostname and address.username is None
    email = (address.scheme == "mailto" and not address.netloc
             and "@" in address.path and not address.query and not address.fragment)
    check((secure or email) and "\\" not in uri and not any(ord(c) <= 32 for c in uri),
          "Use HTTPS links or plain mailto addresses.")


def check_text_modes(content):
    for args, op in content.operations:
        if op == b"Tr":
            check(int(args[0]) not in (3, 7), "Remove invisible text.")


def check_action(action, links):
    check(isinstance(action, DictionaryObject) and
          action.get("/S") in ("/GoTo", "/URI") and "/Next" not in action,
          "Use simple internal bookmarks or web links.")
    if action["/S"] == "/URI":
        uri = str(action["/URI"])
        check_uri(uri)
        if links is not None and urlsplit(uri).scheme == "https":
            links.add(uri)


def check_object(obj, pdf, links):
    forbidden = {"/OpenAction", "/AA", "/JS", "/JavaScript", "/EmbeddedFiles",
                 "/EF", "/AF", "/RichMediaContent", "/XFA", "/AcroForm", "/Metadata",
                 "/OCProperties", "/Collection", "/Launch"}
    check(not forbidden.intersection(obj) and obj.get("/Type") not in
          ("/EmbeddedFile", "/Filespec", "/OCG", "/OCMD"),
          "Remove attachments, forms, layers, scripts or private metadata.")
    # Reusable page fragments have their own drawing instructions.
    if obj.get("/Subtype") == "/Form":
        check_text_modes(ContentStream(obj, pdf))
    # Tagged structure elements may have /A layout attributes.
    if "/A" in obj and obj.get("/Type") != "/StructElem":
        check_action(obj["/A"], links)


def check_page(page):
    check(page.extract_text().strip(), "Each page needs selectable text.")
    for ref in page.get("/Annots", []):
        item = ref.get_object()
        check(item.get("/Subtype") == "/Link" and not int(item.get("/F", 0)) & 35,
              "Only visible link annotations are supported.")
    check_text_modes(page.get_contents())


def inspect(data, links=None):
    pdf = PdfReader(BytesIO(data), strict=True)
    check(not pdf.is_encrypted, "Remove encryption.")
    check("/Prev" not in pdf.trailer, "Export a fresh copy without incremental revisions.")
    root = pdf.root_object
    check(pdf.metadata and str(pdf.metadata.title or "").strip() and str(root.get("/Lang", "")).strip(),
          "Provide a document title and language.")
    check(set(pdf.metadata) == {"/Title"}, "Review document properties and keep only the title.")
    for obj in dictionaries(pdf):
        check_object(obj, pdf, links)
    check(len(pdf.pages) > 0, "Add a readable page.")
    for page in pdf.pages:
        check_page(page)
    return "/StructTreeRoot" in root


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    if sys.platform == "linux":
        import resource

        limit = 512 * 1024 * 1024
        resource.setrlimit(resource.RLIMIT_AS, (limit, limit))
    try:
        links = set()
        tagged = inspect(sys.stdin.buffer.read(), links)
        if destination := os.getenv("CV_WEB_LINKS"):
            with open(destination, "w", encoding="utf-8") as output:
                json.dump(sorted(links), output)
    except InvalidCV as exc:
        print("CV check:", exc)
        sys.exit(1)
    except Exception:
        print("CV check: Invalid structure or unreadable PDF.")
        sys.exit(1)
    print("CV check passed.", "Structure tree present." if tagged else
          "Untagged PDF. Review reading order manually.")
