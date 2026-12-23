"""End to end: the real main.py between a fake Stream Dock (WebSocket server) and a fake light API (HTTP server).

Nothing here talks to a real service or device: the plugin gets the fake API's address and a test token from the
environment, so it reads no credentials file.
"""

from __future__ import annotations

import asyncio
import base64
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import websockets

ROOT = Path(__file__).resolve().parents[1]
PREFIX = "com.example.light."
TOKEN = "test-token"


class FakeLightApi:
    """GET /devices, GET /devices/{id}, POST /devices/{id}; checks the token; records every call."""

    def __init__(self, write_delay: float = 0.0):
        self.calls = []
        self.devices = {"lamp-1": {"name": "Desk lamp", "on": False, "level": 40}}
        self.write_delay = write_delay  # a slow service, so fast knob turns arrive while a write is in flight
        api = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args):
                pass

            def _reply(self, status, body):
                data = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def _authorised(self):
                if self.headers.get("Authorization") != f"Bearer {TOKEN}":
                    self._reply(401, {"error": "bad token"})
                    return False
                return True

            def do_GET(self):
                if not self._authorised():
                    return
                api.calls.append(("GET", self.path, None))
                if self.path == "/devices":
                    self._reply(200, [{"id": k, "name": v["name"]} for k, v in api.devices.items()])
                elif self.path.startswith("/devices/") and self.path[9:] in api.devices:
                    d = api.devices[self.path[9:]]
                    self._reply(200, {"on": d["on"], "level": d["level"]})
                else:
                    self._reply(404, {"error": "not found"})

            def do_POST(self):
                if not self._authorised():
                    return
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
                api.calls.append(("POST", self.path, body))
                if "level" in body:
                    time.sleep(api.write_delay)
                device = api.devices.get(self.path[9:])
                if device is None:
                    self._reply(404, {"error": "not found"})
                    return
                device.update({k: v for k, v in body.items() if k in ("on", "level")})
                self._reply(200, {})

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def posts(self):
        return [body for method, _, body in self.calls if method == "POST"]


def png_size(data_url: str) -> tuple[int, int]:
    raw = base64.b64decode(data_url.split(",", 1)[1])
    assert raw[:8] == b"\x89PNG\r\n\x1a\n"
    return int.from_bytes(raw[16:20], "big"), int.from_bytes(raw[20:24], "big")


async def scenario(api: FakeLightApi, log_dir: Path) -> None:
    received: asyncio.Queue = asyncio.Queue()
    connected = asyncio.Event()
    holder: dict = {}

    async def handler(ws):
        holder["ws"] = ws
        holder["register"] = json.loads(await ws.recv())
        connected.set()
        async for message in ws:
            await received.put(json.loads(message))

    async def send(event, action, context, payload):
        await holder["ws"].send(
            json.dumps({"event": event, "action": PREFIX + action, "context": context, "payload": payload})
        )

    async def expect(predicate, timeout=10):
        async with asyncio.timeout(timeout):
            while True:
                message = await received.get()
                if predicate(message):
                    return message

    async def until(condition, timeout=10):
        async with asyncio.timeout(timeout):
            while not condition():
                await asyncio.sleep(0.05)

    def image(context):
        return lambda m: m["event"] == "setImage" and m["context"] == context

    async with websockets.serve(handler, "127.0.0.1", 0) as server:
        port = server.sockets[0].getsockname()[1]
        env = {
            **os.environ,
            "PLUGIN_SERVICE_URL": api.url,
            "PLUGIN_SERVICE_TOKEN": TOKEN,
            "PLUGIN_LOG_DIR": str(log_dir),
        }
        env.pop("PLUGIN_FAKE_SERVICE", None)
        args = ["-port", str(port), "-pluginUUID", "uuid-1", "-registerEvent", "registerPlugin", "-info", "{}"]
        # asyncio's own subprocess, so waiting for the plugin never blocks the fake Stream Dock's event loop
        proc = await asyncio.create_subprocess_exec(
            sys.executable,
            "main.py",
            *args,
            cwd=ROOT,
            env=env,
            stdout=asyncio.subprocess.DEVNULL,
            stderr=asyncio.subprocess.DEVNULL,
        )
        try:
            async with asyncio.timeout(20):
                await connected.wait()
            assert holder["register"] == {"event": "registerPlugin", "uuid": "uuid-1"}

            await send("willAppear", "toggle", "k", {"settings": {}, "controller": "Keypad"})
            await send("willAppear", "level", "n", {"settings": {"step": "2"}, "controller": "Knob"})
            assert png_size((await expect(image("k")))["payload"]["image"]) == (144, 144)
            assert png_size((await expect(image("n")))["payload"]["image"]) == (176, 112)
            # both read the light and redraw with its level (the first pictures show "--")
            seen = set()
            await expect(lambda m: m["event"] == "setImage" and (seen.add(m["context"]) or seen >= {"k", "n"}))

            # the key turns the light on (shown at once, then confirmed)
            await send("keyUp", "toggle", "k", {"settings": {}})
            await until(lambda: {"on": True} in api.posts())

            # ten fast ticks while each write takes 0.3 s: 40 -> 60 in steps of 2, coalesced into a few writes
            for _ in range(10):
                await send("dialRotate", "level", "n", {"ticks": 1})
            await until(lambda: api.devices["lamp-1"]["level"] == 60)
            levels = [b["level"] for b in api.posts() if "level" in b]
            assert levels[-1] == 60
            assert len(levels) <= 3, levels  # without coalescing there would be ten

            # the property inspector asks for the device list
            await send("sendToPlugin", "level", "n", {"request": "listDevices"})
            listed = await expect(lambda m: m["event"] == "sendToPropertyInspector" and m["context"] == "n")
            assert listed["payload"] == {"devices": [{"id": "lamp-1", "name": "Desk lamp"}]}
        finally:
            if "ws" in holder:
                await holder["ws"].close()
            try:
                async with asyncio.timeout(5):
                    await proc.wait()  # the plugin exits when Stream Dock closes the socket
            except TimeoutError:
                proc.kill()
                await proc.wait()
                raise AssertionError("the plugin did not exit after the socket closed") from None


def test_plugin_end_to_end(tmp_path):
    api = FakeLightApi(write_delay=0.3)
    try:
        asyncio.run(scenario(api, tmp_path))
    finally:
        api.server.shutdown()
