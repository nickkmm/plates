"""The customer portal domain: the customer pedidos a portal user builds,
sends and gets back to fix. Only its base exists: the SQL for
customer_pedidos and customer_pedido_lines (repository.py) and the state
rules (service.py). The JSON API and the screens come later (see
docs/CUSTOMER_PORTAL.md).

Dependency rule: app.portal imports app.shared and app.orders, and no other
package imports app.portal. Stdlib and third-party libraries are always
fine.
"""
