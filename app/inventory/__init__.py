"""The inventory domain: the JSON API of the /inventory screen (api.py, models
in schemas.py), the stock overview and Alistamiento rules (service.py) and the
SQL for the blank_preparations and inventory_categories tables
(repository.py, which the order save's ALISTAMIENTO lines also use).

Dependency rule: other code may import app.inventory. app.inventory imports
app.shared and app.auth. Stdlib and third-party libraries are always fine.
"""
