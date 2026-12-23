"""A small MiraBox Stream Dock plugin runtime: WebSocket connection, event dispatch, action base class, logging.

Derived from the MiraboxSpace StreamDock-Plugin-SDK (Python template, MIT licence; the copyright and permission
notice is in THIRD_PARTY_NOTICES.md, which must ship with the plugin). Changes: actions come from an
explicit table (PyInstaller sees every module), the action learns its controller ("Keypad" / "Knob") from
willAppear, every handler is wrapped so one failure cannot close the connection, and sends are serialised.
"""

from __future__ import annotations

import json
import logging
import os
import sys
import threading
from collections.abc import Callable, Mapping
from logging.handlers import RotatingFileHandler
from typing import Any

import websocket

log = logging.getLogger("plugin")

# Events whose handler receives the payload, by method name on the action.
INPUT_EVENTS = {
    "keyDown": "on_key_down",
    "keyUp": "on_key_up",
    "dialDown": "on_dial_down",
    "dialUp": "on_dial_up",
    "dialRotate": "on_dial_rotate",
    "touchTap": "on_touch_tap",
    "sendToPlugin": "on_send_to_plugin",
}


def app_dir() -> str:
    """The folder of the executable when packaged, else the folder of this file."""
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


def assets_dir() -> str | None:
    """The plugin's image folder: PLUGIN_ASSETS_DIR, else static/img next to the executable (packaged), else
    <plugin id>.sdPlugin/static/img next to the source (development)."""
    configured = os.environ.get("PLUGIN_ASSETS_DIR")
    if configured:
        return configured
    beside = os.path.join(app_dir(), "static", "img")
    if os.path.isdir(beside):
        return beside
    for name in sorted(os.listdir(app_dir())):
        candidate = os.path.join(app_dir(), name, "static", "img")
        if name.endswith(".sdPlugin") and os.path.isdir(candidate):
            return candidate
    return None


def setup_logging(level: int = logging.INFO) -> None:
    """Log to logs/plugin.log next to the executable (or in PLUGIN_LOG_DIR), and to stderr when there is a console."""
    log.setLevel(level)
    if log.handlers:
        return
    formatter = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    if sys.stderr is not None:  # a windowed (console=False) executable has no stderr
        console = logging.StreamHandler()
        console.setFormatter(formatter)
        log.addHandler(console)
    try:
        folder = os.environ.get("PLUGIN_LOG_DIR") or os.path.join(app_dir(), "logs")
        os.makedirs(folder, exist_ok=True)
        file = RotatingFileHandler(
            os.path.join(folder, "plugin.log"), maxBytes=1_000_000, backupCount=2, encoding="utf-8"
        )
        file.setFormatter(formatter)
        log.addHandler(file)
    except OSError as e:
        log.warning("no log file: %s", e)


class Action:
    """One placed instance of an action (one key or knob). Stream Dock identifies it by `context`.

    Subclasses override the on_* handlers they need. The runtime sets `controller`, `width` and `height` right
    after construction and then calls `on_appeared()`.
    """

    keep_alive_when_hidden = False

    def __init__(self, action: str, context: str, settings: dict, plugin: Plugin):
        self.action = action
        self.context = context
        self.settings = dict(settings or {})
        self.plugin = plugin
        self.controller: str | None = None
        self.width: int | None = None
        self.height: int | None = None
        self.visible = False  # set by the runtime on willAppear / willDisappear
        self._last_image: str | None = None

    # --- lifecycle (override as needed) ---
    def on_appeared(self) -> None: ...
    def on_reappeared(self) -> None:
        """A kept-alive instance (keep_alive_when_hidden) is visible again: forget the last picture, so it is sent
        again, and run the appearance hook again (it restarts whatever on_will_disappear stopped)."""
        self._last_image = None
        self.on_appeared()

    def on_will_disappear(self) -> None: ...
    def on_delete(self) -> None:
        self.on_will_disappear()

    def on_did_receive_settings(self, settings: dict) -> None:
        self.settings = dict(settings or {})

    # --- input (override as needed) ---
    def on_key_down(self, payload: dict) -> None: ...
    def on_key_up(self, payload: dict) -> None: ...
    def on_dial_down(self, payload: dict) -> None: ...
    def on_dial_up(self, payload: dict) -> None: ...
    def on_dial_rotate(self, payload: dict) -> None: ...
    def on_touch_tap(self, payload: dict) -> None:
        self.on_dial_up(payload)  # the N4 Pro screen above a knob (upstream): same as pressing the knob

    def on_send_to_plugin(self, payload: dict) -> None: ...

    # --- output ---
    @property
    def is_knob(self) -> bool:
        return self.controller == "Knob"

    def size(self) -> tuple[int, int]:
        """Drawable size: what Stream Dock reported, else 176x112 for a knob and 144x144 for a key."""
        if self.width and self.height:
            return int(self.width), int(self.height)
        return (176, 112) if self.is_knob else (144, 144)

    def set_image(self, data_url: str) -> bool:
        """Send a picture (a PNG data URL). Skips a picture identical to the last one; returns whether it sent."""
        if data_url == self._last_image:
            return False
        self._last_image = data_url
        self.plugin.send({"event": "setImage", "context": self.context, "payload": {"target": 0, "image": data_url}})
        return True

    def set_title(self, title: str) -> None:
        self.plugin.send({"event": "setTitle", "context": self.context, "payload": {"title": title, "target": 0}})

    def set_state(self, state: int) -> None:
        self.plugin.send({"event": "setState", "context": self.context, "payload": {"state": state}})

    def set_settings(self, settings: dict) -> None:
        self.settings = dict(settings)
        self.plugin.send({"event": "setSettings", "context": self.context, "payload": self.settings})

    def show_ok(self) -> None:
        self.plugin.send({"event": "showOk", "context": self.context})

    def show_alert(self) -> None:
        self.plugin.send({"event": "showAlert", "context": self.context})

    def send_to_property_inspector(self, payload: dict) -> None:
        self.plugin.send(
            {"event": "sendToPropertyInspector", "action": self.action, "context": self.context, "payload": payload}
        )


ActionFactory = Callable[[str, str, dict, "Plugin"], Action | None]


def factory_from_table(table: Mapping[str, type[Action]], **dependencies: Any) -> ActionFactory:
    """create(action_uuid, context, settings, plugin): the class is picked by the last segment of the UUID."""

    def create(action_uuid: str, context: str, settings: dict, plugin: Plugin) -> Action | None:
        cls = table.get(action_uuid.rsplit(".", 1)[-1])
        return cls(action_uuid, context, settings, plugin, **dependencies) if cls else None

    return create


class Plugin:
    """The connection to Stream Dock and the routing of its events to one Action per context."""

    def __init__(self, port: int, plugin_uuid: str, register_event: str, create_action: ActionFactory):
        self.plugin_uuid = plugin_uuid
        self.register_event = register_event
        self.actions: dict[str, Action] = {}
        self.closed = threading.Event()
        self._create_action = create_action
        self._send_lock = threading.Lock()
        self.ws = websocket.WebSocketApp(
            f"ws://127.0.0.1:{port}",
            on_open=self._on_open,
            on_message=lambda ws, message: self.handle(message),
            on_error=lambda ws, error: self._on_error(error),
            on_close=lambda ws, code, reason: self.closed.set(),
        )

    def run(self) -> None:
        """Connect on a daemon thread and block until the connection closes."""
        threading.Thread(target=self.ws.run_forever, daemon=True).start()
        self.closed.wait()

    def _on_error(self, error: Exception) -> None:
        if isinstance(error, websocket.WebSocketConnectionClosedException) or "closed normally" in str(error):
            log.info("Stream Dock closed the connection")
        else:
            log.error("WebSocket error: %s", error)

    def _on_open(self, ws: Any) -> None:
        log.info("connected to Stream Dock")
        self.send({"event": self.register_event, "uuid": self.plugin_uuid})

    def send(self, message: dict) -> None:
        """Send one message; safe from any thread."""
        text = json.dumps(message)
        with self._send_lock:
            try:
                self.ws.send(text)
            except Exception as e:  # noqa: BLE001 -- closed or not yet open: drop it, the next redraw sends again
                log.warning("cannot send %s: %s", message.get("event"), e)

    def handle(self, text: str) -> None:
        """Dispatch one message from Stream Dock. Never raises."""
        try:
            data = json.loads(text)
        except ValueError:
            log.error("not JSON: %.200s", text)
            return
        event = data.get("event")
        context = data.get("context")
        payload = data.get("payload") or {}
        action = self.actions.get(context)
        try:
            if event == "willAppear":
                if action is None:
                    self._appear(data, context, payload)
                elif not action.visible:  # a kept-alive instance that was hidden comes back
                    action.visible = True
                    action.on_reappeared()
                # else: a repeated willAppear for a visible instance; ignore it
            elif event == "willDisappear" and action:
                action.visible = False
                action.on_will_disappear()
                if not action.keep_alive_when_hidden:
                    del self.actions[context]
            elif event == "deleteAction" and action:
                action.on_delete()
                self.actions.pop(context, None)
            elif event == "didReceiveSettings" and action:
                action.on_did_receive_settings(payload.get("settings") or {})
            elif event in INPUT_EVENTS and action:
                for dimension in ("width", "height"):
                    if dimension in payload:
                        setattr(action, dimension, payload[dimension])
                getattr(action, INPUT_EVENTS[event])(payload)
        except Exception:
            log.exception("%s on %s failed", event, context)

    def _appear(self, data: dict, context: str, payload: dict) -> None:
        action = self._create_action(data.get("action", ""), context, payload.get("settings") or {}, self)
        if action is None:
            log.error("unknown action %r", data.get("action"))
            return
        action.controller = payload.get("controller")
        action.width = payload.get("width")
        action.height = payload.get("height")
        self.actions[context] = action
        action.visible = True
        action.on_appeared()
