"""The Jinja logout form removes the point of sale's local draft.

The Next.js screen /orders/new keeps its draft, which holds personal data, in
localStorage; the Jinja pages share that origin. The contract under test: the
"Salir" form of _nav.html removes the key the front end declares.
"""

from __future__ import annotations

import re
from pathlib import Path

from tests.web._helpers import log_in

ROOT = Path(__file__).resolve().parents[2]
STORAGE_MODULE = ROOT / "frontend" / "src" / "lib" / "order-draft-storage.ts"


def test_the_logout_form_removes_the_order_draft(client, test_credentials):
    key = re.search(r'ORDER_DRAFT_STORAGE_KEY = "([^"]+)"', STORAGE_MODULE.read_text(encoding="utf-8"))
    assert key is not None
    assert log_in(client, *test_credentials).status_code == 200
    html = client.get("/records/search-pdf").get_data(as_text=True)
    assert 'class="logout"' in html
    handler = re.search(
        r'querySelector\("form\.logout"\)\.addEventListener\("submit", function \(\) \{(.*?)\n    \}\);', html, re.S,
    )
    assert handler is not None
    assert f'localStorage.removeItem("{key.group(1)}")' in handler.group(1)
