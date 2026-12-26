from __future__ import annotations

import argparse
import re
import sys
from collections.abc import Iterable, Sequence

import psycopg
from psycopg.rows import DictRow

from app.orders import repository as orders_repository
from app.shared import db
from app.siigo import config as siigo_config

MAX_LAST_NUMBER = 999_998
_NUMBER_IN_TEXT = re.compile(r"(?<![0-9])[0-9]{1,6}(?![0-9])")

Connection = psycopg.Connection[DictRow]


class CutoverRefusedError(Exception):
    pass


def highest_order_number(values: Iterable[str]) -> tuple[int, str]:
    found = ((int(number), value) for value in values for number in _NUMBER_IN_TEXT.findall(value))
    return max(found, default=(0, ""))


def _check_last_number(conn: Connection, last_number: int) -> None:
    if not 1 <= last_number <= MAX_LAST_NUMBER:
        raise CutoverRefusedError(f"the number must be between 1 and {MAX_LAST_NUMBER}, got {last_number}")
    highest, stored = highest_order_number(orders_repository.distinct_order_numbers(conn))
    if last_number < highest:
        raise CutoverRefusedError(f"{last_number} is below the highest order number in plates, {highest} ({stored!r})")


def start_counter(conn: Connection, last_number: int) -> None:
    current = orders_repository.last_order_number(conn)
    if current is not None:
        raise CutoverRefusedError(f"the counter already exists, its last number is {current}")
    _check_last_number(conn, last_number)
    if not orders_repository.create_order_number_counter(conn, last_number):
        raise CutoverRefusedError("the counter was created by another run")


def advance_counter(conn: Connection, last_number: int) -> None:
    if siigo_config.transfers_enabled():
        raise CutoverRefusedError("turn SIIGO_TRANSFERS_ENABLED off before moving the counter")
    current = orders_repository.last_order_number(conn)
    if current is None:
        raise CutoverRefusedError("the counter doesn't exist yet, create it with --last-number")
    _check_last_number(conn, last_number)
    if not orders_repository.advance_order_number_counter(conn, last_number):
        raise CutoverRefusedError(f"the counter only moves forward and its last number is {current}")


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m app.orders.cutover", description="Create or advance the order-number counter.",
    )
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--last-number", type=int, metavar="N", help="create the counter after the last hand-made NT")
    mode.add_argument("--advance-to", type=int, metavar="N", help="move the counter forward, with the flag off")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        with db.get_conn() as conn:
            if args.last_number is not None:
                last_number = args.last_number
                start_counter(conn, last_number)
            else:
                last_number = args.advance_to
                advance_counter(conn, last_number)
    except CutoverRefusedError as error:
        print(f"Cutover refused: {error}", file=sys.stderr)
        return 1
    print(f"Order-number counter set to {last_number}: the next order gets {last_number + 1}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
