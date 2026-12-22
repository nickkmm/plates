from __future__ import annotations

import re
import unicodedata

_WHITESPACE = re.compile(r"\s+")


def strip_accents(text: str) -> str:
    nfkd = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in nfkd if not unicodedata.combining(ch))


def fold(text: str) -> str:
    return _WHITESPACE.sub(" ", strip_accents(text).upper()).strip()


def upper_text(value: str | None) -> str | None:
    return _WHITESPACE.sub(" ", unicodedata.normalize("NFC", value or "").upper()).strip() or None
