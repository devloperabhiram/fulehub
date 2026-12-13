"""FUELVERSE Python Analytics & Processing Module (NumPy + Pandas)."""

from .analytics import analyze_sales_dataframe, analyze_tank_variance, forecast_fuel_demand
from .diagnostics import get_python_diagnostics
from .intelligence import (
    analyze_ops_telemetry,
    answer_business_copilot,
    answer_developer_copilot,
    generate_technical_report,
)

__all__ = [
    "analyze_sales_dataframe",
    "analyze_tank_variance",
    "forecast_fuel_demand",
    "get_python_diagnostics",
    "analyze_ops_telemetry",
    "answer_developer_copilot",
    "generate_technical_report",
    "answer_business_copilot",
]
__version__ = "1.0.0"
