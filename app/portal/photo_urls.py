from __future__ import annotations

from app.portal.repository import CustomerPedidoLineRecord
from app.portal.schemas import PedidoLinePhotosOut
from app.shared.uploads import PHOTO_MIMETYPES

PHOTO_FILE_RESPONSE = {
    "description": "OK",
    "content": {
        mimetype: {"schema": {"type": "string", "format": "binary"}} for mimetype in sorted(PHOTO_MIMETYPES.values())
    },
}


def line_photos_out(line: CustomerPedidoLineRecord, pedido_url: str) -> PedidoLinePhotosOut:
    def url(side: str, photo_id: int | None) -> str | None:
        return f"{pedido_url}/lines/{line.id}/photos/{side}?v={photo_id}" if photo_id is not None else None

    return PedidoLinePhotosOut(front=url("front", line.front_photo_id), back=url("back", line.back_photo_id))
