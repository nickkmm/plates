from __future__ import annotations

import re

from app.shared.normalize_text import fold, upper_text

MSG_ORDER_NUMBER_REQUIRED = "Escribe el número del pedido."
MSG_ORDER_NUMBER = "Escribe el N.º de pedido solo con números, por ejemplo 4235. Si son dos, 4235-4236."
MSG_NIT = "Revisa el NIT: escribe 9 números y el dígito de verificación, por ejemplo 900123456-8."
MSG_NIT_CHECK_DIGIT = "El dígito de verificación no corresponde a este NIT. Revisa el número."
MSG_CEDULA = "Escribe la cédula solo con números, entre 5 y 10."
MSG_PHONE = "Escribe un teléfono de 10 números, por ejemplo 3001234567."
MSG_EMAIL = "Escribe un correo como nombre@correo.com."

_ORDER_PREFIX = re.compile(r"^(?:PEDIDO|ORDEN|NT|N\.?\s?O|N)?[\s#°º.:|]*")
_ORDER_NUMBER = re.compile(r"(\d{1,6})(?:\s?[-/]\s?(\d{1,6}))?\s?/?")
_EXPLICIT_CHECK_DIGIT = re.compile(r"[-\s]\s*\d$")
_NIT_WEIGHTS = (3, 7, 13, 17, 19, 23, 29, 37, 41, 43)
_EMAIL = re.compile(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+")
_CYRILLIC_LOOKALIKES = str.maketrans("АВЕКМНОРСТУХЗ", "ABEKMHOPCTYX3")
_PURCHASE_ORDER_SIGN = re.compile(r"N[°º]\s*")


def _digits(value: str) -> str:
    return "".join(ch for ch in value if ch in "0123456789")


def normalize_order_number(value: str | None) -> str:
    text = _ORDER_PREFIX.sub("", fold(value or ""))
    if not fold(value or ""):
        raise ValueError(MSG_ORDER_NUMBER_REQUIRED)
    match = _ORDER_NUMBER.fullmatch(text)
    if match is None:
        raise ValueError(MSG_ORDER_NUMBER)
    first, last = int(match[1]), int(match[2]) if match[2] else None
    if first == 0 or (last is not None and last <= first):
        raise ValueError(MSG_ORDER_NUMBER)
    return str(first) if last is None else f"{first}-{last}"


def nit_check_digit(base: str) -> str:
    total = sum(int(digit) * weight for digit, weight in zip(reversed(base), _NIT_WEIGHTS, strict=False))
    remainder = total % 11
    return str(remainder if remainder < 2 else 11 - remainder)


def _split_nit(value: str) -> tuple[str, str | None]:
    digits = _digits(value)
    is_company = digits[:1] in ("8", "9")
    has_check_digit = (
        _EXPLICIT_CHECK_DIGIT.search(value.strip()) is not None
        or len(digits) == 11
        or (len(digits) == 10 and is_company)
    )
    return (digits[:-1], digits[-1]) if has_check_digit else (digits, None)


def _normalize_nit(value: str) -> str:
    base, check_digit = _split_nit(value)
    if not 6 <= len(base) <= 10:
        raise ValueError(MSG_NIT)
    expected = nit_check_digit(base)
    if check_digit is not None and check_digit != expected:
        raise ValueError(MSG_NIT_CHECK_DIGIT)
    return f"{base}-{expected}"


def _normalize_cedula(value: str) -> str:
    digits = _digits(value)
    if _EXPLICIT_CHECK_DIGIT.search(value):
        if nit_check_digit(digits[:-1]) != digits[-1]:
            raise ValueError(MSG_CEDULA)
        digits = digits[:-1]
    if not 5 <= len(digits) <= 10 or re.search(r"[A-Z]", value):
        raise ValueError(MSG_CEDULA)
    return digits


def normalize_document_number(document_type: str | None, value: str | None) -> str | None:
    text = upper_text(value)
    if text is None:
        return None
    if document_type == "NIT":
        return _normalize_nit(text)
    if document_type == "CÉDULA":
        return _normalize_cedula(text)
    return re.sub(r"[\s.]", "", text) or None


def document_search_key(value: str | None) -> str:
    return re.sub(r"[^0-9A-Z]", "", fold(value or ""))


def normalize_phone(value: str | None) -> str | None:
    text = (value or "").strip()
    if not text:
        return None
    digits = _digits(text)
    if text.startswith("+") and not digits.startswith("57") and 8 <= len(digits) <= 15:
        return f"+{digits}"
    if len(digits) == 12 and digits.startswith("57"):
        digits = digits[2:]
    if len(digits) == 13 and digits.startswith("6023"):
        digits = digits[3:]
    if len(digits) == 8 and digits[0] in "1245678":
        digits = f"60{digits}"
    if len(digits) != 10 or not digits.startswith(("3", "60")) or re.search(r"[A-Za-z]", text):
        raise ValueError(MSG_PHONE)
    return digits


def normalize_email(value: str | None) -> str | None:
    text = (value or "").strip().lower()
    if not text:
        return None
    if not _EMAIL.fullmatch(text):
        raise ValueError(MSG_EMAIL)
    return text


def normalize_vehicle_code(value: str | None) -> str | None:
    text = upper_text(value)
    return text.translate(_CYRILLIC_LOOKALIKES).replace(" ", "") or None if text else None


def normalize_receipt_number(value: str | None) -> str | None:
    text = upper_text(value)
    return re.sub(r"\s*-\s*|\s+", "-", text) if text else None


def normalize_client_order_number(value: str | None) -> str | None:
    text = upper_text(value)
    return _PURCHASE_ORDER_SIGN.sub("N° ", text) if text else None
