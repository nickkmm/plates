"""/review/* -- the queue of plates flagged is_possible_duplicate for a human
to resolve by hand (edit, mark not-a-duplicate, or delete). The writes are
app/orders/service.py's, shared with /api/plates; an unknown plate_id just
goes back to the queue."""

from __future__ import annotations

from contextlib import suppress

from flask import Blueprint, redirect, render_template, request, url_for

from app.orders import repository as orders_repository
from app.orders import service
from app.shared import db
from app.shared.auth import permission_required

bp = Blueprint("review", __name__)


@bp.get("/review")
@permission_required("duplicates.review")
def review():
    with db.get_conn() as conn:
        rows = orders_repository.review_rows(conn)
    return render_template("review.html", rows=rows)


@bp.post("/review/update")
@permission_required("duplicates.review")
def review_update():
    plate_id = int(request.form["plate_id"])
    plate_number = (request.form.get("plate_number") or "").strip() or None
    with suppress(service.PlateNotFoundError), db.get_conn() as conn:
        service.update_plate(
            conn,
            plate_id,
            plate_type=(request.form.get("plate_type") or "").strip(),
            plate_number=plate_number,
            quantity=int(request.form.get("quantity") or 0),
            is_voided=request.form.get("is_voided") == "on",
        )
        conn.commit()
    return redirect(url_for("review.review"))


@bp.post("/review/resolve")
@permission_required("duplicates.review")
def review_resolve():
    with suppress(service.PlateNotFoundError), db.get_conn() as conn:
        service.mark_plate(conn, int(request.form["plate_id"]), is_possible_duplicate=False)
        conn.commit()
    return redirect(url_for("review.review"))


@bp.post("/review/delete")
@permission_required("duplicates.review")
def review_delete():
    with suppress(service.PlateNotFoundError), db.get_conn() as conn:
        service.delete_plate(conn, int(request.form["plate_id"]))
        conn.commit()
    return redirect(url_for("review.review"))
