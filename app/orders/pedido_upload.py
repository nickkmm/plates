"""One entry point for an uploaded pedido, whatever format it came in.

The file is recognised by its content, never by its extension (people rename
files and browsers guess MIME types): PDF -> `pdf_extract`, .xlsx ->
`xlsx_extract`. Anything else raises `PdfExtractError` with a Spanish message
the routes show as is.

`read_uploaded_pedido` is the one the pages and the JSON API call: a parser
crash becomes a logged `PdfExtractError` too, and the characters PostgreSQL
can't store are dropped.
"""

from __future__ import annotations

import logging
from typing import Any

from app.orders.pdf_extract import ParsedPedido, PdfExtractError, parse_pedido_pdf
from app.orders.xlsx_extract import parse_pedido_xlsx

_PDF_MAGIC = b"%PDF"
_ZIP_MAGIC = b"PK\x03\x04"           # .xlsx is a zip container
_OLE_MAGIC = b"\xd0\xcf\x11\xe0"     # legacy .xls

UNSUPPORTED_MESSAGE = "No reconocimos el archivo. Sube el PDF del pedido o el Excel (.xlsx)."
UNREADABLE_MESSAGE = "No pudimos leer el archivo. Sube un PDF o un Excel (.xlsx)."


def parse_uploaded_pedido(data: bytes) -> ParsedPedido:
    """Parse an uploaded pedido (PDF or .xlsx). Raises PdfExtractError."""
    if not data:
        raise PdfExtractError("El archivo está vacío. Sube el PDF del pedido o el Excel (.xlsx).")
    # The PDF spec allows a little junk before the header; readers look in the first KB.
    if _PDF_MAGIC in data[:1024]:
        return parse_pedido_pdf(data)
    if data.startswith(_ZIP_MAGIC):
        return parse_pedido_xlsx(data)
    if data.startswith(_OLE_MAGIC):
        raise PdfExtractError(
            "Ese es un Excel antiguo (.xls). Ábrelo, guárdalo como «Libro de Excel (.xlsx)» y vuelve a subirlo."
        )
    raise PdfExtractError(UNSUPPORTED_MESSAGE)


def _storable(value: Any) -> Any:
    """A text without what PostgreSQL can't store: NUL and lone surrogates."""
    if not isinstance(value, str):
        return value
    return value.replace("\0", "").encode("utf-8", "ignore").decode("utf-8").strip()


def read_uploaded_pedido(data: bytes, logger: logging.Logger) -> ParsedPedido:
    """parse_uploaded_pedido for a file from outside INGSE: an unexpected
    parser failure is logged and raised as a PdfExtractError, and the
    characters PostgreSQL can't store are dropped from every text."""
    try:
        pedido = parse_uploaded_pedido(data)
    except PdfExtractError:
        raise
    except Exception as e:  # never a 500 on a bad upload
        logger.exception("Unexpected failure parsing uploaded pedido")
        raise PdfExtractError(UNREADABLE_MESSAGE) from e
    return pedido.model_copy(update={
        **{name: _storable(value) for name, value in pedido},
        "lines": [
            line.model_copy(update={name: _storable(value) for name, value in line}) for line in pedido.lines
        ],
    })
