"""Runtime diagnostics for FUELVERSE Python Engine."""

from __future__ import annotations

import os
import platform
import sys
import time
import numpy as np
import pandas as pd

STARTED_AT = time.time()


def get_python_diagnostics() -> dict[str, object]:
    """Return Python interpreter, NumPy, Pandas, and process runtime metadata."""
    return {
        "status": "healthy",
        "engine": "FUELVERSE Python Backend Engine",
        "pythonVersion": sys.version.split()[0],
        "platform": platform.platform(),
        "pid": os.getpid(),
        "uptimeSeconds": round(time.time() - STARTED_AT, 2),
        "libraries": {
            "numpy": np.__version__,
            "pandas": pd.__version__,
        },
        "capabilities": [
            "sales_dataframe_aggregation",
            "tank_dip_variance_zscore",
            "numpy_demand_forecasting",
        ],
    }
