from __future__ import annotations

import sys

from app.siigo import client, config


def transfer_type_problem(document_types: list[client.JsonObject]) -> str | None:
    transfer_type = next(
        (entry for entry in document_types if entry.get("id") == config.TRANSFER_DOCUMENT_ID), None
    )
    if transfer_type is None:
        return f"document type {config.TRANSFER_DOCUMENT_ID} not found"
    if transfer_type.get("automatic_number") is not False:
        return f"document type {config.TRANSFER_DOCUMENT_ID} doesn't have manual numbering"
    return None


def main() -> int:
    try:
        problem = transfer_type_problem(client.get_document_types("CC"))
    except client.SiigoFailure as error:
        problem = f"{type(error).__name__}: {error}"
    if problem:
        print(f"Siigo check failed: {problem}")
        return 1
    print(f"Siigo check passed: document type {config.TRANSFER_DOCUMENT_ID} has manual numbering")
    return 0


if __name__ == "__main__":
    sys.exit(main())
