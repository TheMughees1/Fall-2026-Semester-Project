"""Bound each symbolic calculation to a separate process."""

import json
import os
import subprocess
import sys
import threading

from .common import BASE, InputError, require

capacity = threading.BoundedSemaphore(1)


def solve(payload):
    raw = json.dumps(payload, ensure_ascii=False).encode()
    require(len(raw) < 5000, "Shorten the equation.")
    require(capacity.acquire(blocking=False), "Finish the current calculation first.")
    try:
        env = {
            k: v
            for k, v in os.environ.items()
            if k not in {"OPENAI_API_KEY", "AIRLABS_API_KEY"}
        }
        done = subprocess.run(
            [sys.executable, "-B", "-X", "utf8", "-m", "modules.equation_solver"],
            input=raw,
            capture_output=True,
            cwd=str(BASE),
            env=env,
            timeout=14,
        )
        require(
            done.returncode == 0 and done.stdout,
            "The solver reached a resource limit. Try a smaller expression.",
        )
        out = json.loads(done.stdout)
        require("error" not in out, out.get("error", "Invalid equation."))
        return out
    except subprocess.TimeoutExpired:
        raise InputError(
            "This calculation exceeded 14 seconds. Simplify it or try a numerical root."
        ) from None
    finally:
        capacity.release()
