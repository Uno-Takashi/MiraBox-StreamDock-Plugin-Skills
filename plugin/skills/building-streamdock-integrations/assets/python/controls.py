"""Control rules that do not depend on Stream Dock or on the service: stepping, coalescing writes, confirming.

Everything here is testable with fakes: work is started through a `run` callable and time passes through a
`sleep` callable, so tests replace both.
"""

from __future__ import annotations

import threading
from collections.abc import Callable

Runner = Callable[[Callable[[], None]], None]


def start_thread(job: Callable[[], None]) -> None:
    """The default runner: one daemon thread per job (service calls never run on the WebSocket thread)."""
    threading.Thread(target=job, daemon=True).start()


def step_level(level: int, ticks: int, step: int, low: int = 0, high: int = 100) -> int:
    """The level `ticks` steps away, on multiples of `step`, clamped to low..high (a knob stops at its ends).

    From 46 with a step of 5: one tick up is 50, one tick down is 45.
    """
    if ticks == 0:
        return level
    if ticks > 0:
        target = (level // step + ticks) * step
    else:
        target = (-(-level // step) + ticks) * step
    return max(low, min(high, target))


class LatestValueWriter:
    """Writes the latest requested value, coalescing requests that arrive while a write is in flight.

    A fast knob spin produces many requests; only the value requested last is written once the current write
    finishes. `on_done(value, error)` runs after the last write: with the value written, or with the error (the
    rest of the queue is dropped after an error, so a failing service is not hammered).
    """

    def __init__(
        self,
        write: Callable[[int], None],
        on_done: Callable[[int | None, Exception | None], None],
        run: Runner = start_thread,
    ):
        self._write = write
        self._on_done = on_done
        self._run = run
        self._lock = threading.Lock()
        self._target: int | None = None
        self._writing = False
        self._generation = 0  # one per write loop: only the newest loop reports, so an old result never wins

    @property
    def busy(self) -> bool:
        with self._lock:
            return self._writing

    def request(self, value: int) -> None:
        with self._lock:
            self._target = value
            if self._writing:
                return  # the running worker picks the new target up
            self._writing = True
            self._generation += 1
            generation = self._generation
        self._run(lambda: self._loop(generation))

    def _loop(self, generation: int) -> None:
        written: int | None = None
        while True:
            with self._lock:
                target = self._target
                if target is None or target == written:
                    self._writing = False
                    self._target = None
                    break
            try:
                self._write(target)
            except Exception as e:  # noqa: BLE001 -- any failure must end the run, or the writer stays busy
                with self._lock:
                    self._writing = False
                    self._target = None
                    newest = generation == self._generation
                if newest:
                    self._on_done(None, e)
                return
            written = target
        with self._lock:
            newest = generation == self._generation
        if newest:
            self._on_done(written, None)


def confirm(
    read: Callable[[], object], want: object, attempts: int, interval: float, sleep: Callable[[float], None]
) -> object:
    """Read until the value equals `want` or the attempts run out; returns the last value read (None if none).

    Cloud status often lags a command by seconds: show the target at once, then confirm with this.
    """
    seen = None
    for _ in range(attempts):
        sleep(interval)
        try:
            seen = read()
        except Exception:  # noqa: BLE001, S112 -- a failed read is one unconfirmed attempt: try again
            continue
        if seen == want:
            break
    return seen
