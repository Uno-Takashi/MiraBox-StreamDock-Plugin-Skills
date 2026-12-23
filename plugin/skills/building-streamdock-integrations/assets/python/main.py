"""Entry point and composition root of the plugin (also the PyInstaller entry point).

Stream Dock starts the plugin as:

    Light.exe -port <port> -pluginUUID <uuid> -registerEvent <event> -info <json>

PLUGIN_FAKE_SERVICE=1 uses the in-memory fake service (try the plugin without an account); otherwise the
service URL and token come from the environment or the credentials file the user created (service.py).
"""

from __future__ import annotations

import argparse
import sys
import time
from collections.abc import Sequence

from actions import ACTIONS, Services
from service import service_from_environment
from streamdock import Plugin, app_dir, assets_dir, factory_from_table, log, setup_logging


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="A MiraBox Stream Dock plugin. Stream Dock starts it; it is not run by hand."
    )
    parser.add_argument("-port", type=int, required=True, help="Stream Dock's WebSocket port")
    parser.add_argument("-pluginUUID", required=True, help="the plugin's id for this session")
    parser.add_argument("-registerEvent", required=True, help="the event that registers the plugin")
    parser.add_argument("-info", required=True, help="Stream Dock and device information (JSON)")
    return parser.parse_args(argv)


def build_plugin(args: argparse.Namespace, services: Services | None = None) -> Plugin:
    if services is None:
        service, source = service_from_environment(app_dir())
        log.info("service: %s", source)  # where the credentials came from, never the values
        services = Services(service, assets_dir=assets_dir())
    if services.service is None:
        log.warning("the service is not configured: the controls show SET UP")
    return Plugin(args.port, args.pluginUUID, args.registerEvent, factory_from_table(ACTIONS, services=services))


def main(argv: Sequence[str] | None = None, startup_delay: float = 1.0) -> int:
    setup_logging()
    try:
        args = parse_args(argv)
    except SystemExit:
        # A windowed executable has no console for argparse's message: leave one in logs/plugin.log.
        log.error("started without Stream Dock's arguments; Stream Dock starts this program, it is not run by hand")
        raise
    log.info("plugin start")
    time.sleep(startup_delay)  # as the SDK does: give Stream Dock a moment before connecting
    build_plugin(args).run()
    log.info("plugin stopped")
    return 0


if __name__ == "__main__":
    sys.exit(main())
