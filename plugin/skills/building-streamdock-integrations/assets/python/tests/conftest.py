"""Make the template's modules importable from the tests (they sit one folder up)."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
