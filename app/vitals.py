"""Deterministic vital-sign and lab parsers (creatinine, blood pressure, SpO2, temperature).

Each reads the structured vitals_and_labs first, then the raw text, and drops physiologically
impossible values so a typo can never trigger (or hide) a red flag.
"""

from __future__ import annotations

import re

from app.schemas import ExtractedMedicalData


def extract_creatinine_value(extracted: ExtractedMedicalData, raw_text: str) -> float | None:
    """Parse serum creatinine in mg/dL from vitals_and_labs or raw text."""
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("creatinine", "creat", "scr", "cr")):
            m = re.search(r"(\d+(?:\.\d+)?)", item.value)
            if m:
                val = float(m.group(1))
                if 0.2 <= val <= 30.0:
                    return val
    m = re.search(r"(?:creatinine|creat|s\.?\s*cr)[^0-9]{0,15}(\d+(?:\.\d+)?)", raw_text.lower())
    if m:
        val = float(m.group(1))
        if 0.2 <= val <= 30.0:
            return val
    return None


def extract_bp_values(extracted: ExtractedMedicalData, raw_text: str) -> list[tuple[int, int, str]]:
    """Extract (systolic, diastolic, evidence) tuples from vitals_and_labs and raw_text."""
    results: list[tuple[int, int, str]] = []
    seen: set[tuple[int, int]] = set()
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("bp", "blood pressure", "बीपी", "రక్తపోటు")):
            m = re.search(r"(\d{2,3})\s*/\s*(\d{2,3})", item.value)
            if m:
                sbp, dbp = int(m.group(1)), int(m.group(2))
                if (sbp, dbp) not in seen and 40 <= sbp <= 300 and 20 <= dbp <= 200:
                    seen.add((sbp, dbp))
                    results.append((sbp, dbp, f"BP {sbp}/{dbp} mmHg"))
    for m in re.finditer(
        r"(?:bp|blood pressure|बीपी|రక్తపోటు)[^0-9]{0,12}(\d{2,3})\s*/\s*(\d{2,3})", raw_text, re.IGNORECASE
    ):
        sbp, dbp = int(m.group(1)), int(m.group(2))
        if (sbp, dbp) not in seen and 40 <= sbp <= 300 and 20 <= dbp <= 200:
            seen.add((sbp, dbp))
            results.append((sbp, dbp, f"BP {sbp}/{dbp} mmHg"))
    return results


def extract_spo2_values(extracted: ExtractedMedicalData, raw_text: str) -> list[tuple[int, str]]:
    """Extract (SpO2 %, evidence) pairs from vitals_and_labs and raw text."""
    results: list[tuple[int, str]] = []
    seen: set[int] = set()
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("spo2", "oxygen", "o2 sat", "saturation")):
            m = re.search(r"(\d{2,3})", item.value)
            if m:
                val = int(m.group(1))
                if 40 <= val <= 100 and val not in seen:
                    seen.add(val)
                    results.append((val, f"SpO2 {val}%"))
    for m in re.finditer(r"(?:spo2|sp02|o2\s*sat|oxygen)[^0-9]{0,10}(\d{2,3})\s*%?", raw_text, re.IGNORECASE):
        val = int(m.group(1))
        if 40 <= val <= 100 and val not in seen:
            seen.add(val)
            results.append((val, f"SpO2 {val}%"))
    return results


def extract_temp_f(extracted: ExtractedMedicalData, raw_text: str) -> list[tuple[float, str]]:
    """Extract (temperature in °F, evidence) pairs from vitals_and_labs; Celsius is converted."""
    results: list[tuple[float, str]] = []
    for item in extracted.vitals_and_labs:
        if any(k in item.name.lower() for k in ("temp", "fever", "temperature", "बुखार", "జ్వరం")):
            m = re.search(r"(\d{2,3}(?:\.\d+)?)", item.value)
            if m:
                val = float(m.group(1))
                unit = (item.unit or item.value).lower()
                if "c" in unit and 35.0 <= val <= 44.0:
                    val_f = val * 9.0 / 5.0 + 32.0
                    results.append((val_f, f"Temp {val}°C ({val_f:.1f}°F)"))
                elif 95.0 <= val <= 110.0:
                    results.append((val, f"Temp {val:.1f}°F"))
    return results
