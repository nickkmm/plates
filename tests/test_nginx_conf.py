"""Static checks of the plates-proxy nginx config (deploy/nginx/nginx.conf).

No Docker and no database: the file is read as text. The end-to-end check
(X-Real-IP reaching the gunicorn access log) is in docs/LOCAL_DEVELOPMENT.md.
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NGINX_CONF = ROOT / "deploy" / "nginx" / "nginx.conf"
ROUTES_DIR = ROOT / "deploy" / "nginx" / "routes"
COMPOSE = ROOT / "docker-compose.yml"
TEST_WORKFLOW = ROOT / ".github" / "workflows" / "test.yml"

PASS_THROUGH_HEADERS = [
    "proxy_set_header Host $http_host;",
    "proxy_set_header X-Real-IP $http_x_real_ip;",
    "proxy_set_header X-Forwarded-For $http_x_forwarded_for;",
    "proxy_set_header X-Forwarded-Proto $http_x_forwarded_proto;",
]


def _without_comments(text: str) -> str:
    return "\n".join(line.split("#", 1)[0] for line in text.splitlines())


def _conf() -> str:
    return _without_comments(NGINX_CONF.read_text(encoding="utf-8"))


def _location_bodies(conf: str) -> list[str]:
    """The text between the braces of every `location` block."""
    bodies = []
    for match in re.finditer(r"\blocation\b[^{;]*\{", conf):
        depth, start = 1, match.end()
        pos = start
        while depth:
            if conf[pos] == "{":
                depth += 1
            elif conf[pos] == "}":
                depth -= 1
            pos += 1
        bodies.append(conf[start : pos - 1])
    return bodies


def _compose_services() -> dict[str, str]:
    """Each top-level service of docker-compose.yml, comments stripped."""
    text = _without_comments(COMPOSE.read_text(encoding="utf-8"))
    services_block = re.search(r"^services:\n(.*?)(?=^\S)", text, re.M | re.S)
    assert services_block
    parts = re.split(r"^  (\w[\w-]*):\n", services_block.group(1), flags=re.M)
    return dict(zip(parts[1::2], parts[2::2], strict=True))


def test_headers_are_passed_through_unchanged():
    conf = _conf()
    for header in PASS_THROUGH_HEADERS:
        assert header in conf


def test_client_address_is_never_rewritten():
    conf = _conf()
    for forbidden in ("$remote_addr", "$proxy_add_x_forwarded_for", "real_ip_header", "set_real_ip_from"):
        assert forbidden not in conf


def test_no_location_sets_its_own_headers():
    bodies = _location_bodies(_conf())
    assert bodies
    for body in bodies:
        assert "proxy_set_header" not in body


def test_route_files_set_no_headers():
    routes = sorted(ROUTES_DIR.glob("*.conf"))
    assert routes
    for route in routes:
        assert "proxy_set_header" not in _without_comments(route.read_text(encoding="utf-8")), route.name


def test_login_is_routed_to_next():
    conf = _without_comments((ROUTES_DIR / "login.conf").read_text(encoding="utf-8"))
    match = re.search(r"\blocation\s*=\s*/login\s*\{([^}]*)\}", conf)
    assert match
    assert match.group(1).split() == ["proxy_pass", "$front;"]


def test_customers_is_routed_to_next():
    conf = _without_comments((ROUTES_DIR / "customers.conf").read_text(encoding="utf-8"))
    for location in (r"=\s*/customers", r"/customers/"):
        match = re.search(rf"\blocation\s*{location}\s*\{{([^}}]*)\}}", conf)
        assert match, location
        assert match.group(1).split() == ["proxy_pass", "$front;"]


def test_inventory_is_routed_to_next():
    conf = _without_comments((ROUTES_DIR / "inventory.conf").read_text(encoding="utf-8"))
    locations = re.findall(r"\blocation\s*([^{]*)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [(["=", "/inventory"], ["proxy_pass", "$front;"])]


def test_public_declaration_is_routed_to_next():
    conf = _without_comments((ROUTES_DIR / "public-declaration.conf").read_text(encoding="utf-8"))
    locations = re.findall(r"\blocation\s*([^{]*)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/declaracion"], ["proxy_pass", "$front;"]),
    ]


def test_prices_is_routed_to_next_and_the_old_url_redirects():
    conf = _without_comments((ROUTES_DIR / "prices.conf").read_text(encoding="utf-8"))
    match = re.search(r"\blocation\s*=\s*/prices\s*\{([^}]*)\}", conf)
    assert match
    assert match.group(1).split() == ["proxy_pass", "$front;"]
    # The old Spanish URL: a relative 301, never built from nginx's own host and port.
    redirects = re.findall(r"\blocation\s*=\s*/(\w+)\s*\{([^}]*)\}", conf)
    assert [(path, body.split()) for path, body in redirects if path != "prices"] == [
        ("prec" + "ios", ["absolute_redirect", "off;", "return", "301", "/prices;"]),
    ]


def test_production_is_routed_to_next_and_the_old_urls_redirect():
    conf = _without_comments((ROUTES_DIR / "production.conf").read_text(encoding="utf-8"))
    old = "/produc" + "cion"
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/production"], ["proxy_pass", "$front;"]),
        # The old Spanish URLs: relative 301s, never built from nginx's own host and port.
        (["=", old], ["absolute_redirect", "off;", "return", "301", "/production;"]),
        # The old order detail opens the order panel.
        (["~", f"^{old}/(\\d+)$"], ["absolute_redirect", "off;", "return", "301", "/production?order=$1;"]),
    ]


def test_declarations_is_routed_to_next_and_the_old_urls_redirect():
    conf = _without_comments((ROUTES_DIR / "declarations.conf").read_text(encoding="utf-8"))
    old = "/declara" + "ciones"
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/declarations"], ["proxy_pass", "$front;"]),
        # The old Spanish URLs: relative 301s, never built from nginx's own host and port.
        (["=", old], ["absolute_redirect", "off;", "return", "301", "/declarations;"]),
        # The old detail opens the declaration.
        (["~", f"^{old}/(\\d+)$"], ["absolute_redirect", "off;", "return", "301", "/declarations?declaration=$1;"]),
    ]


def test_cash_summary_is_routed_to_next_and_the_old_urls_redirect_with_the_range():
    conf = _without_comments((ROUTES_DIR / "cash-summary.conf").read_text(encoding="utf-8"))
    old = "/cua" + "dre"
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/cash-summary"], ["proxy_pass", "$front;"]),
        # The old Spanish URLs: relative 301s that carry desde/hasta as from/to.
        (["=", old], ["absolute_redirect", "off;", "return", "301", "/cash-summary?from=$arg_desde&to=$arg_hasta;"]),
        (
            ["=", old + "/pdf"],
            ["absolute_redirect", "off;", "return", "301", "/api/cash-summary/pdf?from=$arg_desde&to=$arg_hasta;"],
        ),
    ]


def test_users_is_routed_to_next_and_the_old_urls_redirect():
    conf = _without_comments((ROUTES_DIR / "users.conf").read_text(encoding="utf-8"))
    old = "/usu" + "arios"
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/users"], ["proxy_pass", "$front;"]),
        # The old Spanish URLs: relative 301s, never built from nginx's own host and port.
        (["=", old], ["absolute_redirect", "off;", "return", "301", "/users;"]),
        (["=", old + "/nu" + "evo"], ["absolute_redirect", "off;", "return", "301", "/users?user=new;"]),
        (["~", "^" + old + r"/(\d+)$"], ["absolute_redirect", "off;", "return", "301", "/users?user=$1;"]),
    ]
    # The roles URLs are roles.conf's: the users regex leaves them alone.
    regex = re.compile(locations[3][0].split()[1])
    assert not regex.match(old + "/roles") and not regex.match(old + "/roles/nu" + "evo")
    assert regex.match(old + "/12")


def test_orders_is_routed_to_next_and_the_old_urls_redirect():
    conf = _without_comments((ROUTES_DIR / "orders.conf").read_text(encoding="utf-8"))
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/orders"], ["proxy_pass", "$front;"]),
        # The old list keeps its query string; an old order URL opens its panel.
        (["=", "/records"], ["absolute_redirect", "off;", "return", "301", "/orders$is_args$args;"]),
        (["~", r"^/records/(\d+)(?:/edit)?$"], ["absolute_redirect", "off;", "return", "301", "/orders?order=$1;"]),
        # The old search by file opens the lookup panel.
        (["=", "/records/search-pdf"], ["absolute_redirect", "off;", "return", "301", "/orders?lookup=1;"]),
    ]
    # The old edit page opens the panel too; the search by file has its own exact location.
    regex = re.compile(locations[2][0].split()[1])
    assert regex.match("/records/42").group(1) == "42"
    assert regex.match("/records/42/edit").group(1) == "42"
    for path in ("/records/42/save", "/records/delete", "/records/search-pdf", "/records/x/edit"):
        assert not regex.match(path)


def test_point_of_sale_is_routed_to_next_and_the_old_urls_redirect():
    conf = _without_comments((ROUTES_DIR / "pos.conf").read_text(encoding="utf-8"))
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/orders/new"], ["proxy_pass", "$front;"]),
        # The old page keeps its query string (?declaration_id=<id>); the upload page has none.
        (["=", "/ingest"], ["absolute_redirect", "off;", "return", "301", "/orders/new$is_args$args;"]),
        (["=", "/ingest/pdf"], ["absolute_redirect", "off;", "return", "301", "/orders/new;"]),
    ]


def test_duplicates_is_routed_to_next_and_the_old_url_redirects():
    conf = _without_comments((ROUTES_DIR / "duplicates.conf").read_text(encoding="utf-8"))
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/orders/duplicates"], ["proxy_pass", "$front;"]),
        # The old Flask URL: a relative 301, never built from nginx's own host and port.
        (["=", "/review"], ["absolute_redirect", "off;", "return", "301", "/orders/duplicates;"]),
    ]


def test_roles_is_routed_to_next_and_the_old_urls_redirect():
    conf = _without_comments((ROUTES_DIR / "roles.conf").read_text(encoding="utf-8"))
    old = "/usu" + "arios/roles"
    locations = re.findall(r"\blocation\s+([^{]+)\{([^}]*)\}", conf)
    assert [(path.split(), body.split()) for path, body in locations] == [
        (["=", "/users/roles"], ["proxy_pass", "$front;"]),
        # The old Spanish URLs: relative 301s, never built from nginx's own host and port.
        (["=", old], ["absolute_redirect", "off;", "return", "301", "/users/roles;"]),
        (["=", old + "/nu" + "evo"], ["absolute_redirect", "off;", "return", "301", "/users/roles?role=new;"]),
        (["~", "^" + old + r"/([A-Za-z0-9_]+)$"], ["absolute_redirect", "off;", "return", "301", "/users/roles?role=$1;"]),
    ]
    regex = re.compile(locations[3][0].split()[1])
    assert regex.match(old + "/point_of_sale") and regex.match(old + "/custom_1a2b3c4d")
    assert not regex.match(old + "/custom_1/delete")


def test_resolver_body_size_and_routes_include():
    conf = _conf()
    assert "resolver 127.0.0.11" in conf
    assert "client_max_body_size 40m" in conf
    assert "include /etc/nginx/routes/*.conf" in conf


def test_ci_checks_the_same_nginx_image_as_compose():
    proxy_image = re.search(r"^\s*image:\s*(nginx:\S+)", _compose_services()["proxy"], re.M)
    assert proxy_image
    ci_images = set(
        re.findall(r"\bnginx:[\w.-]+", _without_comments(TEST_WORKFLOW.read_text(encoding="utf-8")))
    )
    assert ci_images == {proxy_image.group(1)}


def test_plates_web_alias_belongs_to_proxy_only():
    services = _compose_services()
    holders = [name for name, block in services.items() if "plates_web" in block]
    assert holders == ["proxy"]
    assert re.search(r"edge:\s*\n\s*aliases:\s*\n\s*- plates_web\b", services["proxy"])
