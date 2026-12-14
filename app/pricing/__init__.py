"""The pricing domain: the JSON API of the /prices screen (api.py, models in
schemas.py), the price rules (service.py) and the SQL for the
plate_type_prices table (repository.py).

Dependency rule: other code may import app.pricing. app.pricing imports
app.shared and app.auth. Stdlib and third-party libraries are always fine.
"""
