"""Render the existing V29 sandbox without executing the old test suite."""
from pathlib import Path
import contextlib
import io
import runpy

root = Path(__file__).resolve().parents[1]
src = io.StringIO()
with contextlib.redirect_stdout(src):
    runpy.run_path(str(root / 'tests/v29-fixture.py'))
setup, marker, _ = src.getvalue().partition('do $spy$')
assert marker and 'create function private.eli_v29_scan' in setup
print(setup)
print((root / 'patches/eli_v30_goals.sql').read_text())
print((root / 'tests/v30-isolated.sql').read_text())
