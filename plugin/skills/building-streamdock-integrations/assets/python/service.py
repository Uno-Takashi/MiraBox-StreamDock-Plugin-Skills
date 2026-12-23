"""The outside service behind a port: what the controls need, an HTTP adapter and an in-memory fake.

The example is a light with power and a level (0-100) behind a small HTTP API:

    GET  {base}/devices            -> [{"id": "...", "name": "..."}]
    GET  {base}/devices/{id}       -> {"on": true, "level": 40}
    POST {base}/devices/{id}       <- {"on": false} or {"level": 46}

Replace the adapter with the real service's client and keep the port small. Credentials come only from places
the user configured: the environment, or a credentials file (PLUGIN_CREDENTIALS_FILE, else credentials.env next to
the executable, a file the README tells the user to create). The source is logged, never the values; see
`load_credentials`.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Protocol

log = logging.getLogger("plugin")

URL_KEY = "PLUGIN_SERVICE_URL"
TOKEN_KEY = "PLUGIN_SERVICE_TOKEN"
KEYS = (URL_KEY, TOKEN_KEY)
FILE_KEY = "PLUGIN_CREDENTIALS_FILE"  # a credentials file the user chose
DEFAULT_FILE = "credentials.env"  # next to the executable; created by the user as the README says

# A request that takes longer than this is treated as failed. The verified plugins used 10 seconds for a cloud
# API: long enough for a slow mobile connection, short enough that a key does not look dead.
TIMEOUT_SECONDS = 10.0


class ServiceError(Exception):
    """Any failure talking to the service: network, HTTP status, or an error reported by the API."""


@dataclass(frozen=True)
class LightState:
    on: bool
    level: int  # percent, 0-100


@dataclass(frozen=True)
class Device:
    id: str
    name: str


class LightService(Protocol):
    """The port: everything the controls need from the service."""

    def list_devices(self) -> list[Device]: ...
    def read(self, device_id: str) -> LightState: ...
    def set_power(self, device_id: str, on: bool) -> None: ...
    def set_level(self, device_id: str, level: int) -> None: ...


def hmac_signature(token: str, secret: str, timestamp_ms: int, nonce: str) -> str:
    """base64(HMAC-SHA256(secret, token + timestamp_ms + nonce)): the signing scheme some smart-home clouds use.

    Build it per request with a fresh timestamp and nonce. Not used by the example API; kept as a tested example.
    """
    digest = hmac.new(secret.encode(), f"{token}{timestamp_ms}{nonce}".encode(), hashlib.sha256).digest()
    return base64.b64encode(digest).decode("ascii")


class HttpLightService:
    """The adapter for the example HTTP API, standard library only."""

    def __init__(self, base_url: str, token: str, timeout: float = TIMEOUT_SECONDS):
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.timeout = timeout

    def _request(self, method: str, path: str, body: dict | None = None):
        data = json.dumps(body).encode() if body is not None else None
        request = urllib.request.Request(self.base_url + path, data=data, method=method)
        request.add_header("Authorization", f"Bearer {self.token}")
        if data is not None:
            request.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                raw = response.read()
        except urllib.error.HTTPError as e:
            raise ServiceError(f"HTTP {e.code} for {method} {path}") from e
        except (urllib.error.URLError, TimeoutError, OSError) as e:
            raise ServiceError(f"cannot reach the service: {e}") from e
        try:
            return json.loads(raw) if raw else None
        except ValueError as e:
            raise ServiceError(f"unexpected answer to {method} {path}") from e

    def list_devices(self) -> list[Device]:
        return [Device(str(d["id"]), str(d.get("name") or d["id"])) for d in self._request("GET", "/devices") or []]

    def read(self, device_id: str) -> LightState:
        state = self._request("GET", f"/devices/{urllib.parse.quote(device_id, safe='')}") or {}
        return LightState(on=bool(state.get("on")), level=int(state.get("level", 0)))

    def set_power(self, device_id: str, on: bool) -> None:
        self._request("POST", f"/devices/{urllib.parse.quote(device_id, safe='')}", {"on": on})

    def set_level(self, device_id: str, level: int) -> None:
        self._request("POST", f"/devices/{urllib.parse.quote(device_id, safe='')}", {"level": level})


class FakeLightService:
    """In-memory service for tests and for trying the plugin without an account (PLUGIN_FAKE_SERVICE=1)."""

    def __init__(self, delay: float = 0.0):
        self.delay = delay
        self.lock = threading.Lock()
        self.devices = {"lamp-1": {"name": "Desk lamp", "on": False, "level": 40}}
        self.calls: list[tuple] = []

    def _wait(self) -> None:
        if self.delay:
            time.sleep(self.delay)

    def list_devices(self) -> list[Device]:
        self._wait()
        with self.lock:
            return [Device(k, v["name"]) for k, v in self.devices.items()]

    def read(self, device_id: str) -> LightState:
        self._wait()
        with self.lock:
            if device_id not in self.devices:
                raise ServiceError(f"no device {device_id}")
            d = self.devices[device_id]
            return LightState(d["on"], d["level"])

    def set_power(self, device_id: str, on: bool) -> None:
        self._wait()
        with self.lock:
            self.calls.append(("power", device_id, on))
            self.devices[device_id]["on"] = on

    def set_level(self, device_id: str, level: int) -> None:
        self._wait()
        with self.lock:
            self.calls.append(("level", device_id, level))
            self.devices[device_id]["level"] = level


def read_env_file(path: str) -> dict[str, str]:
    """KEY=value lines; blank lines and comments are skipped, surrounding quotes removed.

    UTF-8 with or without a byte-order mark (Notepad writes one). A file in another encoding (PowerShell 5.1's
    `>` writes UTF-16) is reported in the log, never its contents, and read as empty.
    """
    values: dict[str, str] = {}
    try:
        with open(path, encoding="utf-8-sig") as f:
            lines = f.read().splitlines()
    except UnicodeDecodeError:
        log.warning("credentials file is not UTF-8: %s (save it as UTF-8)", path)
        return values
    except OSError:
        return values
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        values[key.strip()] = value
    return values


def load_credentials(base_dir: str, environ: Mapping[str, str] | None = None) -> tuple[dict[str, str], str]:
    """The service URL and token, and where they came from (for the log; never log the values).

    Only places the user configured are read: the environment; else the file named by PLUGIN_CREDENTIALS_FILE;
    else credentials.env next to the executable. Variables in the environment win over the file. When the
    environment sets every key no file is read, so tests never touch the user's real credentials.
    """
    environ = os.environ if environ is None else environ
    from_environment = {k: environ[k] for k in KEYS if environ.get(k)}
    if len(from_environment) == len(KEYS):
        return from_environment, "the environment"
    path = environ.get(FILE_KEY) or os.path.join(base_dir, DEFAULT_FILE)
    from_file = read_env_file(path)
    merged = {**from_file, **from_environment}
    if not from_file:
        return merged, "the environment" if from_environment else "nowhere"
    return merged, path


def service_from_environment(
    base_dir: str, environ: Mapping[str, str] | None = None
) -> tuple[LightService | None, str]:
    """(service, where it came from): the fake when PLUGIN_FAKE_SERVICE=1, the HTTP adapter when configured,
    else (None, the places the user can configure)."""
    environ = os.environ if environ is None else environ
    if environ.get("PLUGIN_FAKE_SERVICE") == "1":
        return FakeLightService(), "the in-memory fake (PLUGIN_FAKE_SERVICE=1)"
    credentials, source = load_credentials(base_dir, environ)
    if credentials.get(URL_KEY) and credentials.get(TOKEN_KEY):
        return HttpLightService(credentials[URL_KEY], credentials[TOKEN_KEY]), f"credentials from {source}"
    where = environ.get(FILE_KEY) or os.path.join(base_dir, DEFAULT_FILE)
    return None, f"not configured: set {URL_KEY} and {TOKEN_KEY}, or write them into {where}"
