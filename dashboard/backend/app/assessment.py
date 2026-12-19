"""Classifies sensor values into normal / warning / critical for the dashboard."""

from .schemas import Assessment, Level

# (normal_low, normal_high, warning_low, warning_high): outside the warning band is critical.
TEMPERATURE_BANDS = (40.0, 65.0, 25.0, 70.0)  # °C, thermophilic composting range
MOISTURE_BANDS = (40.0, 65.0, 30.0, 75.0)  # %

_RANK: dict[Level, int] = {"normal": 0, "warning": 1, "critical": 2}


def classify(value: float, bands: tuple[float, float, float, float]) -> Level:
    lo, hi, wlo, whi = bands
    if lo <= value <= hi:
        return "normal"
    if wlo <= value <= whi:
        return "warning"
    return "critical"


def assess(temperature: float | None, moisture: float | None) -> Assessment:
    t = classify(temperature, TEMPERATURE_BANDS) if temperature is not None else None
    m = classify(moisture, MOISTURE_BANDS) if moisture is not None else None
    issues = []
    if t not in (None, "normal"):
        issues.append("temperature too high" if temperature > TEMPERATURE_BANDS[1] else "temperature too low")
    if m not in (None, "normal"):
        issues.append("compost too wet" if moisture > MOISTURE_BANDS[1] else "compost too dry")
    missing = [name for name, v in (("temperature", t), ("moisture", m)) if v is None]
    if issues:
        summary = "Attention: " + ", ".join(issues)
    else:
        summary = "Composting conditions are optimal"
    if missing:
        summary += f" (no {' or '.join(missing)} reading)"
    levels = [lvl for lvl in (t, m) if lvl is not None]
    overall = max(levels, key=_RANK.__getitem__) if levels else "warning"
    return Assessment(temperature=t, moisture=m, overall=overall, summary=summary)
