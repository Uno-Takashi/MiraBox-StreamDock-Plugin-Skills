# -*- mode: python ; coding: utf-8 -*-
# PyInstaller build of the plugin executable:  pyinstaller --noconfirm main.spec
# The name must match CodePathWin / CodePathMac in manifest.json. PyInstaller does not cross-build: run this on
# Windows for Light.exe and on macOS for Light.

import sys

a = Analysis(
    ["main.py"],
    pathex=["."],
    binaries=[],
    datas=[],
    hiddenimports=["PIL.ImageFont"],
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=["tkinter"],
    noarchive=False,
    optimize=0,
)
pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="Light",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    runtime_tmpdir=None,
    # No console window on Windows (logs go to logs/plugin.log next to the executable). On macOS Stream Dock
    # starts the binary itself, so a console build is expected to open no Terminal window (not observed on a Mac).
    console=sys.platform != "win32",
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
