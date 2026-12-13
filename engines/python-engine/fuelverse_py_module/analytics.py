"""Core fuel retail analytics built on NumPy and Pandas."""

from __future__ import annotations

from typing import Any
import numpy as np
import pandas as pd


def analyze_sales_dataframe(records: list[dict[str, Any]]) -> dict[str, Any]:
    """Aggregate fuel sales rows using Pandas DataFrames and NumPy statistics."""
    if not records:
        return {
            "rowCount": 0,
            "totalLiters": 0.0,
            "totalAmount": 0.0,
            "meanTicket": 0.0,
            "p95Ticket": 0.0,
            "byProduct": [],
        }

    df = pd.DataFrame(records)
    df["liters"] = pd.to_numeric(df.get("liters", 0), errors="coerce").fillna(0.0)
    df["amount"] = pd.to_numeric(df.get("amount", 0), errors="coerce").fillna(0.0)
    if "product" not in df.columns:
        df["product"] = "UNKNOWN"
    df["product"] = df["product"].astype(str).str.upper()

    amounts = df["amount"].to_numpy(dtype=np.float64)
    liters = df["liters"].to_numpy(dtype=np.float64)

    grouped = (
        df.groupby("product", as_index=False)
        .agg(
            transactions=("amount", "count"),
            liters=("liters", "sum"),
            amount=("amount", "sum"),
            avgTicket=("amount", "mean"),
        )
        .sort_values("amount", ascending=False)
    )

    by_product = [
        {
            "product": str(row["product"]),
            "transactions": int(row["transactions"]),
            "liters": round(float(row["liters"]), 3),
            "amount": round(float(row["amount"]), 2),
            "avgTicket": round(float(row["avgTicket"]), 2),
        }
        for _, row in grouped.iterrows()
    ]

    return {
        "engine": "python-pandas-numpy",
        "rowCount": int(len(df)),
        "totalLiters": round(float(np.sum(liters)), 3),
        "totalAmount": round(float(np.sum(amounts)), 2),
        "meanTicket": round(float(np.mean(amounts)), 2),
        "stdTicket": round(float(np.std(amounts)), 2),
        "p95Ticket": round(float(np.percentile(amounts, 95)), 2),
        "byProduct": by_product,
    }


def analyze_tank_variance(readings: list[dict[str, Any]]) -> dict[str, Any]:
    """Compute physical dip vs book stock variance and z-score anomalies."""
    if not readings:
        return {"tankCount": 0, "anomalies": [], "summary": []}

    df = pd.DataFrame(readings)
    df["bookLiters"] = pd.to_numeric(df.get("bookLiters", 0), errors="coerce").fillna(0.0)
    df["dipLiters"] = pd.to_numeric(df.get("dipLiters", 0), errors="coerce").fillna(0.0)
    if "tankId" not in df.columns:
        df["tankId"] = [f"TANK-{i + 1}" for i in range(len(df))]

    df["varianceLiters"] = df["dipLiters"] - df["bookLiters"]
    denom = np.where(df["bookLiters"].to_numpy(dtype=np.float64) > 0, df["bookLiters"].to_numpy(dtype=np.float64), 1.0)
    df["variancePct"] = (df["varianceLiters"].to_numpy(dtype=np.float64) / denom) * 100.0

    var_arr = df["varianceLiters"].to_numpy(dtype=np.float64)
    mean_var = float(np.mean(var_arr))
    std_var = float(np.std(var_arr))
    if std_var > 1e-9:
        z_scores = (var_arr - mean_var) / std_var
    else:
        z_scores = np.zeros_like(var_arr)
    df["zScore"] = z_scores

    summary = []
    anomalies = []
    for _, row in df.iterrows():
        abs_pct = abs(float(row["variancePct"]))
        flagged = abs_pct >= 0.5 or abs(float(row["zScore"])) >= 2.0
        entry = {
            "tankId": str(row["tankId"]),
            "bookLiters": round(float(row["bookLiters"]), 2),
            "dipLiters": round(float(row["dipLiters"]), 2),
            "varianceLiters": round(float(row["varianceLiters"]), 2),
            "variancePct": round(float(row["variancePct"]), 4),
            "zScore": round(float(row["zScore"]), 3),
            "anomalyFlag": flagged,
        }
        summary.append(entry)
        if flagged:
            anomalies.append(entry)

    return {
        "engine": "python-pandas-numpy",
        "tankCount": int(len(df)),
        "netVarianceLiters": round(float(np.sum(var_arr)), 2),
        "anomalyCount": len(anomalies),
        "anomalies": anomalies,
        "summary": summary,
    }


def forecast_fuel_demand(daily_liters: list[float], horizon_days: int = 7) -> dict[str, Any]:
    """Forecast upcoming daily fuel volume using NumPy linear regression."""
    horizon = max(1, min(int(horizon_days), 60))
    arr = np.asarray(daily_liters, dtype=np.float64)
    if arr.size == 0:
        return {"horizonDays": horizon, "forecast": [], "slopePerDay": 0.0}

    if arr.size == 1:
        val = round(float(arr[0]), 2)
        return {
            "engine": "python-numpy-polyfit",
            "horizonDays": horizon,
            "slopePerDay": 0.0,
            "historicalMean": val,
            "forecast": [{"dayOffset": i + 1, "predictedLiters": val} for i in range(horizon)],
        }

    x = np.arange(arr.size, dtype=np.float64)
    slope, intercept = np.polyfit(x, arr, 1)
    future_x = np.arange(arr.size, arr.size + horizon, dtype=np.float64)
    preds = np.maximum(0.0, slope * future_x + intercept)

    return {
        "engine": "python-numpy-polyfit",
        "horizonDays": horizon,
        "slopePerDay": round(float(slope), 3),
        "historicalMean": round(float(np.mean(arr)), 2),
        "forecast": [
            {"dayOffset": int(i + 1), "predictedLiters": round(float(val), 2)}
            for i, val in enumerate(preds)
        ],
    }
