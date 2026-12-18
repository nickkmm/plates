"""Static checks of docker-compose.yml: the SeaweedFS object store and the
rules every service follows. No Docker: the file is read as text."""

import re

from tests.test_nginx_conf import _compose_services

STORE_SERVICES = ("seaweedfs", "seaweedfs-init")


def _networks(block: str) -> set[str]:
    match = re.search(r"^    networks:\n((?:      .*\n?)+)", block, re.M)
    assert match
    return set(re.findall(r"^      -?\s*([\w-]+)", match.group(1), re.M))


def test_store_services_are_internal_only():
    services = _compose_services()
    for name in STORE_SERVICES:
        assert _networks(services[name]) == {"internal"}


def test_store_services_publish_no_port():
    services = _compose_services()
    for name in STORE_SERVICES:
        assert not re.search(r"^    ports:", services[name], re.M)


def test_store_images_are_pinned():
    services = _compose_services()
    for name in STORE_SERVICES:
        image = re.search(r"^    image:\s*(\S+)", services[name], re.M)
        assert image
        assert re.fullmatch(
            r"chrislusf/seaweedfs:(\d+\.\d+(\.\d+)?|[^@\s]*@sha256:[0-9a-f]{64})", image.group(1)
        )


def test_seaweedfs_has_healthcheck_and_its_volume():
    block = _compose_services()["seaweedfs"]
    assert re.search(r"^    healthcheck:", block, re.M)
    assert "- plates_seaweedfs_data:/data" in block


def test_store_services_get_no_env_file():
    services = _compose_services()
    for name in STORE_SERVICES:
        assert "env_file" not in services[name]


def test_seaweedfs_refuses_empty_credentials():
    block = _compose_services()["seaweedfs"]
    assert '[ -z "$$S3_ACCESS_KEY_ID" ]' in block and '[ -z "$$S3_SECRET_ACCESS_KEY" ]' in block
    assert "-s3.config=" in block


def test_web_waits_for_the_store():
    web = _compose_services()["web"]
    assert re.search(r"seaweedfs:\n\s*condition: service_healthy", web)
    assert re.search(r"seaweedfs-init:\n\s*condition: service_completed_successfully", web)
    assert re.search(r"db:\n\s*condition: service_healthy", web)


def test_web_still_mounts_the_uploads_volume():
    web = _compose_services()["web"]
    assert "- plates_uploads:/srv/uploads" in web
    assert "UPLOADS_DIR: /srv/uploads" in web


def test_every_service_rotates_its_json_logs():
    for name, block in _compose_services().items():
        assert re.search(
            r"logging:\n\s*driver: json-file\n\s*options:\n\s*max-size: \"10m\"\n\s*max-file: \"3\"", block
        ), name
