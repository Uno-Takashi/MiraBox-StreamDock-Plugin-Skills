"""Unit tests of the rules, the service adapter's helpers, the renderer and the action base class (no network)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import threading

from controls import LatestValueWriter, confirm, step_level
from render import Picture, data_url, draw_key, draw_knob
from service import FakeLightService, ServiceError, hmac_signature, load_credentials, service_from_environment
from streamdock import Action


def test_step_level_aligns_and_clamps():
    assert step_level(46, 1, 5) == 50
    assert step_level(46, -1, 5) == 45
    assert step_level(40, 3, 2) == 46
    assert step_level(98, 5, 2) == 100
    assert step_level(1, -3, 1) == 0
    assert step_level(40, 0, 2) == 40


def test_writer_coalesces_requests_while_a_write_is_in_flight():
    started, release = threading.Event(), threading.Event()
    written, done = [], []
    finished = threading.Event()

    def write(value):
        written.append(value)
        if len(written) == 1:
            started.set()
            release.wait(5)

    def on_done(value, error):
        done.append((value, error))
        finished.set()

    writer = LatestValueWriter(write, on_done)
    writer.request(42)
    assert started.wait(5)  # the first write is in flight before the next requests arrive
    for value in (44, 46, 48, 46):
        writer.request(value)
    release.set()
    assert finished.wait(5)
    assert written == [42, 46]
    assert done == [(46, None)]
    assert not writer.busy


def test_writer_reports_an_error_and_drops_the_rest():
    done = []
    finished = threading.Event()

    def write(value):
        raise ServiceError("offline")

    writer = LatestValueWriter(write, lambda v, e: (done.append((v, str(e))), finished.set()), run=lambda job: job())
    writer.request(10)
    assert finished.wait(1)
    assert done == [(None, "offline")]
    assert not writer.busy


def test_confirm_reads_until_the_value_matches():
    values = iter([False, False, True, True])
    sleeps = []
    assert confirm(lambda: next(values), True, attempts=10, interval=0.5, sleep=sleeps.append) is True
    assert sleeps == [0.5, 0.5, 0.5]


def test_confirm_gives_the_last_value_when_it_never_matches():
    assert confirm(lambda: False, True, attempts=3, interval=0, sleep=lambda s: None) is False


def test_hmac_signature_matches_the_formula():
    expected = base64.b64encode(hmac.new(b"secret", b"token1700000000000nonce", hashlib.sha256).digest()).decode()
    assert hmac_signature("token", "secret", 1700000000000, "nonce") == expected


def test_credentials_from_the_environment_skip_the_file(tmp_path):
    (tmp_path / "credentials.env").write_text("PLUGIN_SERVICE_URL=http://file\nPLUGIN_SERVICE_TOKEN=file-token\n")
    env = {"PLUGIN_SERVICE_URL": "http://env", "PLUGIN_SERVICE_TOKEN": "env-token"}
    assert load_credentials(str(tmp_path), env) == (env, "the environment")
    partial, source = load_credentials(str(tmp_path), {"PLUGIN_SERVICE_TOKEN": "env-token"})
    assert partial == {"PLUGIN_SERVICE_URL": "http://file", "PLUGIN_SERVICE_TOKEN": "env-token"}
    assert source == str(tmp_path / "credentials.env")


def test_credentials_come_only_from_places_the_user_configured(tmp_path):
    (tmp_path / ".env").write_text("PLUGIN_SERVICE_URL=http://other-tool\nPLUGIN_SERVICE_TOKEN=other\n")
    assert load_credentials(str(tmp_path), {}) == ({}, "nowhere"), "a generic .env is never read"
    chosen = tmp_path / "mine.env"
    chosen.write_text("PLUGIN_SERVICE_URL=http://chosen\nPLUGIN_SERVICE_TOKEN=t\n")
    values, source = load_credentials(str(tmp_path), {"PLUGIN_CREDENTIALS_FILE": str(chosen)})
    assert values["PLUGIN_SERVICE_URL"] == "http://chosen" and source == str(chosen)
    service, where = service_from_environment(str(tmp_path), {})
    assert service is None and "credentials.env" in where and "not configured" in where
    service, where = service_from_environment(str(tmp_path), {"PLUGIN_FAKE_SERVICE": "1"})
    assert isinstance(service, FakeLightService) and "fake" in where


def test_fake_service_records_writes():
    fake = FakeLightService()
    fake.set_level("lamp-1", 50)
    assert fake.read("lamp-1").level == 50
    assert fake.calls == [("level", "lamp-1", 50)]


def test_pictures_have_the_device_sizes_and_are_deterministic():
    states = [
        Picture(label="Desk lamp", value="40", unit="%", level=40, on=True),
        Picture(label="A very long device name that does not fit", value="100", unit="%", level=100, on=False),
        Picture(label="Light", caption="SET UP"),
        Picture(label="Light", value="44", unit="%", level=44, on=True, pending=True, theme="accent"),
        Picture(label="Light", value="40", unit="%", level=40, on=True, offline=True),
    ]
    for p in states:
        assert draw_key(p).size == (144, 144)
        assert draw_knob(p).size == (176, 112)
        assert data_url(draw_knob(p)) == data_url(draw_knob(p))


class _Recorder:
    def __init__(self):
        self.sent = []

    def send(self, message):
        self.sent.append(message)


def test_identical_pictures_are_not_resent():
    plugin = _Recorder()
    action = Action("com.example.light.level", "ctx", {}, plugin)
    assert action.set_image("data:image/png;base64,AAAA") is True
    assert action.set_image("data:image/png;base64,AAAA") is False
    assert action.set_image("data:image/png;base64,BBBB") is True
    assert [m["event"] for m in plugin.sent] == ["setImage", "setImage"]


def test_a_credentials_file_with_a_byte_order_mark_is_read(tmp_path):
    path = tmp_path / "credentials.env"
    path.write_bytes("PLUGIN_SERVICE_URL=http://bom\nPLUGIN_SERVICE_TOKEN=t\n".encode("utf-8-sig"))
    values, _ = load_credentials(str(tmp_path), {})
    assert values == {"PLUGIN_SERVICE_URL": "http://bom", "PLUGIN_SERVICE_TOKEN": "t"}


def test_a_utf16_credentials_file_is_reported_not_fatal(tmp_path, caplog):
    path = tmp_path / "credentials.env"
    path.write_bytes("PLUGIN_SERVICE_URL=http://x\nPLUGIN_SERVICE_TOKEN=secret-value\n".encode("utf-16"))
    with caplog.at_level("WARNING", logger="plugin"):
        service, where = service_from_environment(str(tmp_path), {})
    assert service is None and "not configured" in where
    assert "credentials file is not UTF-8" in caplog.text and str(path) in caplog.text
    assert "secret-value" not in caplog.text
