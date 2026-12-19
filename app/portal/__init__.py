"""The customer portal domain: the customer pedidos a portal user builds,
sends and gets back to fix: the JSON API of the portal user's open pedido
(api.py, /api/portal, models in schemas.py), its rules and the state rules
(service.py), and the SQL for customer_pedidos and customer_pedido_lines
(repository.py). The sent pedidos, the staff side and the screens come later
(see docs/CUSTOMER_PORTAL.md).

Dependency rule: app.portal imports app.shared and app.orders, and no other
package imports app.portal except app/main.py, which registers its blueprint. Stdlib and third-party libraries are always
fine.
"""
