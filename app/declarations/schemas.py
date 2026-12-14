"""The path models of the declaration file download API (app/declarations/api.py).

Plain types: an unknown kind or side is a 404 decided in the view, so
flask-openapi3's own validation never answers.
"""

from __future__ import annotations

from pydantic import BaseModel


class DeclarationPath(BaseModel):
    declaration_id: int


class DeclarationFilePath(BaseModel):
    declaration_id: int
    kind: str


class DeclarationCardPhotoPath(BaseModel):
    declaration_id: int
    card_id: int
    side: str
