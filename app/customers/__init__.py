"""The customers domain: the /customers master-data screen (routes.py), the
/api/customers JSON API (api.py, its models in schemas.py), the customer rules
both use (service.py) and the SQL for the customers and ownership_cards tables
(app/customers/repository/).

Dependency rule: other code may import app.customers. app.customers imports
app.shared and app.auth only. It never imports the orders domain: relink_plates, which
update_customer calls, lives in repository/ownership_cards.py. Stdlib and
third-party libraries are always fine.
"""
