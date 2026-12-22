"""The controllers with an in-memory service, an inline runner (no threads) and a recording plugin."""

from __future__ import annotations

from actions import LevelKnob, Services, ToggleKey
from service import FakeLightService, LightState, ServiceError


class RecordingPlugin:
    def __init__(self):
        self.sent = []

    def send(self, message):
        self.sent.append(message)

    def events(self, name):
        return [m for m in self.sent if m["event"] == name]


def inline(job):
    job()


class TwoLamps(FakeLightService):
    def __init__(self):
        super().__init__()
        self.devices = {
            "lamp-1": {"name": "Desk lamp", "on": True, "level": 40},
            "lamp-2": {"name": "Floor lamp", "on": True, "level": 10},
        }


def make(cls, service, settings=None, controller="Knob"):
    plugin = RecordingPlugin()
    services = Services(service, run=inline, sleep=lambda s: None, poll_seconds=0)
    action = cls("com.example.light.x", "ctx", settings or {}, plugin, services=services)
    action.controller = controller
    action.refresh()  # one read, inline (on_appeared would start the polling loop)
    return action, plugin


def test_the_knob_writes_to_the_newly_chosen_device():
    service = TwoLamps()
    knob, _ = make(LevelKnob, service, {"device": "lamp-1", "step": "2"})
    knob.on_dial_rotate({"ticks": 1})
    knob.on_did_receive_settings({"device": "lamp-2", "step": "2"})
    knob.on_dial_rotate({"ticks": 1})
    assert service.calls == [("level", "lamp-1", 42), ("level", "lamp-2", 12)]
    assert knob.state == LightState(on=True, level=12)


def test_a_failed_write_alerts_and_shows_the_real_value_again():
    class Failing(TwoLamps):
        def set_level(self, device_id, level):
            raise ServiceError("offline")

    knob, plugin = make(LevelKnob, Failing(), {"device": "lamp-1"})
    knob.on_dial_rotate({"ticks": 3})
    assert len(plugin.events("showAlert")) == 1
    assert knob.pending_level is None
    assert knob.state.level == 40


def test_turning_before_anything_was_read_alerts():
    class Unreachable(TwoLamps):
        def read(self, device_id):
            raise ServiceError("offline")

    knob, plugin = make(LevelKnob, Unreachable(), {"device": "lamp-1"})
    knob.on_dial_rotate({"ticks": 1})
    assert len(plugin.events("showAlert")) == 1
    assert len(plugin.events("setImage")) == 1  # the offline picture, drawn once


def test_the_toggle_shows_what_the_service_reports_when_it_does_not_switch():
    class Stuck(TwoLamps):
        def set_power(self, device_id, on):
            self.calls.append(("power", device_id, on))  # accepted, but nothing changes

    key, _ = make(ToggleKey, Stuck(), {"device": "lamp-1"}, controller="Keypad")
    key.on_key_up({"settings": {"device": "lamp-1"}})
    assert key.state.on is True  # it stayed on, so the key shows on
    assert key.pending_power is None


def test_the_toggle_confirms_and_shows_the_new_state():
    service = TwoLamps()
    key, plugin = make(ToggleKey, service, {"device": "lamp-1"}, controller="Keypad")
    key.on_key_up({"settings": {"device": "lamp-1"}})
    assert service.calls == [("power", "lamp-1", False)]
    assert key.state.on is False
    assert not plugin.events("showAlert")


def test_not_configured_controls_say_so_and_alert_on_use():
    key, plugin = make(ToggleKey, None, controller="Keypad")
    assert key.picture().caption == "SET UP"
    key.on_key_up({})
    assert len(plugin.events("showAlert")) == 1
    key.on_send_to_plugin({"request": "listDevices"})
    assert plugin.events("sendToPropertyInspector")[0]["payload"]["error"]


def test_the_device_list_is_sent_to_the_property_inspector():
    knob, plugin = make(LevelKnob, TwoLamps())
    knob.on_send_to_plugin({"request": "listDevices"})
    devices = plugin.events("sendToPropertyInspector")[0]["payload"]["devices"]
    assert [d["id"] for d in devices] == ["lamp-1", "lamp-2"]


def test_a_kept_alive_control_redraws_and_polls_again_when_it_returns():
    from streamdock import Plugin, factory_from_table

    class KeptKnob(LevelKnob):
        keep_alive_when_hidden = True

    jobs = []
    services = Services(TwoLamps(), run=jobs.append, sleep=lambda s: None, poll_seconds=0)
    plugin = Plugin(1, "uuid", "registerPlugin", factory_from_table({"level": KeptKnob}, services=services))
    sent = []
    plugin.send = sent.append
    appear = '{"event": "willAppear", "action": "com.example.light.level", "context": "k", "payload": {"controller": "Knob", "settings": {}}}'
    plugin.handle(appear)
    knob = plugin.actions["k"]
    assert len(jobs) == 1 and not knob.stop.is_set()
    plugin.handle('{"event": "willDisappear", "action": "com.example.light.level", "context": "k", "payload": {}}')
    assert plugin.actions["k"] is knob and knob.stop.is_set()  # kept, polling stopped
    images_before = sum(1 for m in sent if m["event"] == "setImage")
    plugin.handle(appear)
    assert sum(1 for m in sent if m["event"] == "setImage") == images_before + 1  # the picture is sent again
    assert len(jobs) == 2 and not knob.stop.is_set()  # and polling runs again


class CountingLamps(TwoLamps):
    def __init__(self):
        super().__init__()
        self.reads = 0

    def read(self, device_id):
        self.reads += 1
        return super().read(device_id)


def _plugin_with(services, cls):
    from streamdock import Plugin, factory_from_table

    plugin = Plugin(1, "uuid", "registerPlugin", factory_from_table({"level": cls}, services=services))
    plugin.send = lambda message: None
    return plugin


APPEAR = '{"event": "willAppear", "action": "com.example.light.level", "context": "k", "payload": {"controller": "Knob", "settings": {}}}'
DISAPPEAR = '{"event": "willDisappear", "action": "com.example.light.level", "context": "k", "payload": {}}'


def _reads_settle(service, seconds=0.3):
    import time

    time.sleep(seconds)
    before = service.reads
    time.sleep(seconds)
    return before, service.reads


def test_a_repeated_will_appear_is_ignored_and_polling_stops_on_will_disappear():
    from controls import start_thread

    service = CountingLamps()
    plugin = _plugin_with(Services(service, run=start_thread, poll_seconds=0.02), LevelKnob)
    plugin.handle(APPEAR)
    plugin.handle(APPEAR)  # Stream Dock may repeat it; the runtime ignores it for a visible instance
    plugin.handle(DISAPPEAR)
    before, after = _reads_settle(service)
    assert after == before, "no poller is left running after willDisappear"


def test_a_kept_alive_control_polls_again_only_while_visible():
    from controls import start_thread

    class KeptKnob(LevelKnob):
        keep_alive_when_hidden = True

    service = CountingLamps()
    plugin = _plugin_with(Services(service, run=start_thread, poll_seconds=0.02), KeptKnob)
    plugin.handle(APPEAR)
    plugin.handle(DISAPPEAR)
    before, after = _reads_settle(service)
    assert after == before, "hidden: not polling"
    plugin.handle(APPEAR)
    before, after = _reads_settle(service)
    assert after > before, "visible again: polling"
    plugin.handle(DISAPPEAR)
    before, after = _reads_settle(service)
    assert after == before, "hidden again: not polling"
