"""POST /customers/<id> validates the closed vocabularies through
app/customers/service.py: a forged value no <select> offers is rejected with
a 400 instead of being stored as NULL."""

from __future__ import annotations

from app.customers import repository as customers_repository


def test_forged_unknown_type_is_rejected(authenticated_client, db_conn):
    customer_id = customers_repository.resolve_or_create_customer(db_conn, "PTO.V", type="EMPRESA")
    resp = authenticated_client.post(f"/customers/{customer_id}", data={"name": "PTO.V", "customer_type": "XYZ"})
    assert resp.status_code == 400
    assert "El tipo de cliente no es válido" in resp.data.decode()
    customer = customers_repository.get_customer(db_conn, customer_id)
    assert customer is not None
    assert customer.type == "EMPRESA"  # untouched
