"""The controllers: Stream Dock events in, service calls out (always on a worker), pictures back.

UUIDs: <plugin id>.toggle (key) and <plugin id>.level (knob); the last segment picks the class in ACTIONS.
settings: {"device": "" (first device found) | a device id, "step": "1" | "2" | "5", "theme": "mono" | "accent"}

Key: press toggles the power (shown at once, then confirmed against the service). Its picture is the icon the user
chose (static/img/key-on.png / key-off.png, else key.png) with the level drawn on top.
Knob: turn changes the level in steps, clamped at 0 and 100, fast turns coalesced; press toggles the power.
"""

from __future__ import annotations

import threading
import time
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path

from PIL import Image

from controls import LatestValueWriter, Runner, confirm, start_thread, step_level
from render import IconCache, Picture, data_url, draw_key, draw_knob
from service import LightService, LightState
from streamdock import Action, log

POLL_SECONDS = 30.0  # read the device this often while the control is visible
CONFIRM_ATTEMPTS = 20  # cloud status can lag a command by seconds: poll up to 20 x 0.5 s
CONFIRM_INTERVAL = 0.5
STEPS = (1, 2, 5)
DEFAULT_STEP = 2


class Services:
    """What the controllers need, wired by main.py (fakes in tests)."""

    def __init__(
        self,
        service: LightService | None,
        run: Runner = start_thread,
        sleep: Callable[[float], None] = time.sleep,
        poll_seconds: float = POLL_SECONDS,
        assets_dir: str | Path | None = None,
    ):
        self.service = service
        self.run = run
        self.sleep = sleep
        self.poll_seconds = poll_seconds
        self.assets_dir = Path(assets_dir) if assets_dir else None  # the plugin's static/img folder
        self.icons = IconCache()

    def icon(self, *names: str):
        """The first of these PNGs that exists in the plugin's image folder, or None."""
        if self.assets_dir is None:
            return None
        for name in names:
            icon = self.icons.get(self.assets_dir / name)
            if icon is not None:
                return icon
        return None


class LightAction(Action):
    """What the key and the knob share: the device, polling while visible, the picture, the device list."""

    def __init__(self, action: str, context: str, settings: dict, plugin, *, services: Services):
        super().__init__(action, context, settings, plugin)
        self.services = services
        self.lock = threading.RLock()
        self.state: LightState | None = None
        self.device_name = ""
        self.pending_power: bool | None = None
        self.pending_level: int | None = None
        self.device_id: str | None = None  # resolved from the setting on first use, reset when it changes
        self.last_error: str | None = None
        self.stop = threading.Event()

    # --- settings ---
    @property
    def device_setting(self) -> str:
        return str(self.settings.get("device") or "")

    @property
    def step(self) -> int:
        try:
            step = int(str(self.settings.get("step") or DEFAULT_STEP))
        except ValueError:
            return DEFAULT_STEP
        return step if step in STEPS else DEFAULT_STEP

    def resolve_device(self) -> str:
        """The configured device id, or the first one the service lists (cached until the setting changes).

        Call from a worker: it may ask the service for the device list.
        """
        with self.lock:
            if self.device_id is not None:
                return self.device_id
        devices = self.services.service.list_devices()
        wanted = self.device_setting
        found = next((d for d in devices if not wanted or d.id == wanted), None)
        if found is None and not wanted:
            raise LookupError("no device found")
        with self.lock:
            self.device_id = found.id if found else wanted
            self.device_name = found.name if found else wanted
            return self.device_id

    # --- lifecycle ---
    def on_appeared(self) -> None:
        self.set_title("")  # the picture carries everything
        self.redraw()
        if self.services.service is not None:
            self.stop.set()  # never leave a running poller behind
            self.stop = threading.Event()  # a fresh one: a kept-alive control comes back after on_will_disappear
            stop = self.stop
            self.services.run(lambda: self._poll_loop(stop))

    def on_will_disappear(self) -> None:
        self.stop.set()

    def on_did_receive_settings(self, settings: dict) -> None:
        old_device = self.device_setting
        super().on_did_receive_settings(settings)
        if self.device_setting != old_device:
            with self.lock:
                self.state = None
                self.device_id = None  # the next request goes to the newly chosen device
                self.device_name = ""
            self.refresh()
        self.redraw()

    def _poll_loop(self, stop: threading.Event) -> None:
        while not stop.is_set():
            self._read_once()
            stop.wait(self.services.poll_seconds)

    def refresh(self) -> None:
        if self.services.service is not None:
            self.services.run(self._read_once)

    def _read_once(self) -> None:
        try:
            state = self.services.service.read(self.resolve_device())
        except Exception as e:  # noqa: BLE001 -- any failure must leave the poller running: show offline, retry
            message = f"read failed for {self.context}: {e}"
            if message != self.last_error:  # a device that stays offline is logged once, not every poll
                log.warning(message)
                self.last_error = message
            self.redraw(offline=True)  # keep the last reading, dimmed
            return
        self.last_error = None
        with self.lock:
            # While a change is pending, the service may still report the old value: keep showing the target.
            if self.pending_power is None and self.pending_level is None:
                self.state = state
        self.redraw()

    # --- the picture ---
    def picture(self, offline: bool = False) -> Picture:
        with self.lock:
            state, pending_power, pending_level = self.state, self.pending_power, self.pending_level
        theme = str(self.settings.get("theme") or "mono")
        label = self.device_name or "Light"
        if self.services.service is None:
            return Picture(label=label, caption="SET UP", theme=theme)
        if state is None:
            return Picture(label=label, unit="%", offline=offline, theme=theme)
        on = state.on if pending_power is None else pending_power
        level = state.level if pending_level is None else pending_level
        return Picture(
            label=label,
            value=str(level),
            unit="%",
            caption="" if on else "OFF",
            level=level,
            on=on,
            pending=pending_power is not None or pending_level is not None,
            offline=offline,
            theme=theme,
        )

    def redraw(self, offline: bool = False) -> None:
        with self.lock:
            picture = self.picture(offline)
            image = draw_knob(picture) if self.is_knob else draw_key(picture, self.key_icon(picture))
            self.set_image(data_url(image))

    def key_icon(self, picture: Picture) -> Image.Image | None:
        """The user's icon for a key picture (None: a text-only key). The knob's control bar uses step 4's layout."""
        return None

    # --- the property inspector asks for the device list ---
    def on_send_to_plugin(self, payload: dict) -> None:
        if payload.get("request") != "listDevices":
            return
        if self.services.service is None:
            self.send_to_property_inspector({"error": "The service is not configured (see the README)."})
            return

        def job() -> None:
            try:
                devices = self.services.service.list_devices()
            except Exception as e:  # noqa: BLE001 -- a worker thread: report any failure to the inspector
                self.send_to_property_inspector({"error": str(e)})
                return
            self.send_to_property_inspector({"devices": [{"id": d.id, "name": d.name} for d in devices]})

        self.services.run(job)

    # --- power, shared by the key press and the knob press ---
    def toggle_power(self) -> None:
        service = self.services.service
        with self.lock:
            if self.pending_power is not None:
                return  # a change is already on its way
            state = self.state
            want = None if service is None or state is None else not state.on
            self.pending_power = want
        if want is None:
            self.show_alert()  # not configured, or nothing read yet
            return
        self.redraw()

        def job() -> None:
            try:
                device = self.resolve_device()
                service.set_power(device, want)
                seen = confirm(
                    lambda: service.read(device).on, want, CONFIRM_ATTEMPTS, CONFIRM_INTERVAL, self.services.sleep
                )
            except Exception as e:  # noqa: BLE001 -- a worker thread: any failure must clear the pending state
                log.error("power %s failed: %s", want, e)
                with self.lock:
                    self.pending_power = None
                self.redraw()
                self.show_alert()
                return
            with self.lock:
                self.pending_power = None
                current = self.state or LightState(on=want, level=0)
                # Confirmed: show the target. Not confirmed: show what the service reports.
                self.state = replace(current, on=want if seen in (None, want) else bool(seen))
            self.redraw()

        self.services.run(job)


class ToggleKey(LightAction):
    def key_icon(self, picture: Picture) -> Image.Image | None:
        state = {True: "key-on.png", False: "key-off.png"}.get(picture.on)
        return self.services.icon(*([state] if state else []), "key.png")

    def on_key_up(self, payload: dict) -> None:
        if payload.get("settings") is not None:
            self.settings = dict(payload["settings"])
        self.toggle_power()


class LevelKnob(LightAction):
    def __init__(self, action: str, context: str, settings: dict, plugin, *, services: Services):
        super().__init__(action, context, settings, plugin, services=services)
        self.writer = LatestValueWriter(self._write_level, self._level_written, run=services.run)

    def _write_level(self, level: int) -> None:
        self.services.service.set_level(self.resolve_device(), level)

    def _level_written(self, level: int | None, error: Exception | None) -> None:
        with self.lock:
            target = self.pending_level
            if error is None and level is not None and self.state is not None:
                self.state = replace(self.state, level=level)
            # A turn may have asked for another level meanwhile: keep showing that one until it is written.
            if error is not None or self.pending_level == level:
                self.pending_level = None
        if error is not None:
            log.error("level %s failed: %s", target, error)
            self.show_alert()
            self.refresh()
        self.redraw()

    def on_dial_rotate(self, payload: dict) -> None:
        ticks = int(payload.get("ticks") or 0)
        if ticks == 0:
            return
        with self.lock:
            state = self.state
            if self.services.service is None or state is None:
                target = None
            else:
                shown = state.level if self.pending_level is None else self.pending_level
                target = step_level(shown, ticks, self.step)
                self.pending_level = target
        if target is None:
            self.show_alert()
            return
        self.redraw()
        self.writer.request(target)

    def on_dial_up(self, payload: dict) -> None:
        self.toggle_power()


ACTIONS: dict[str, type[LightAction]] = {"toggle": ToggleKey, "level": LevelKnob}
