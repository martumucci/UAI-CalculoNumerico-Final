#!/usr/bin/env python3
"""Convierte los archivos originales de irradiancia (ETSIDI-UPM) al JSON que usa la aplicación.

Uso (desde la raíz del repositorio):

    python3 scripts/prepare_data.py

Lee los ZIP mensuales de ``data/raw/`` y escribe
``frontend/public/data/irradiance.json``. Solo usa la biblioteca estándar.

Criterios:
  * Sensor ``Pinc`` (piranómetro SMP-21A sobre plano inclinado 30°), en W/m².
  * Los valores se copian tal cual: no se interpola, no se suaviza ni se rellena.
  * Un día solo se exporta si está COMPLETO: 11 520 registros, uno cada 5 s
    exactos entre 06:00:00 y 21:59:55 (hora local Europe/Madrid), sin
    duplicados, sin huecos y sin valores no numéricos. Si un día elegido no
    cumple, el script se detiene con un error en lugar de corregirlo.
"""

from __future__ import annotations

import csv
import io
import json
import sys
import zipfile
from datetime import datetime, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "data" / "raw"
OUT_FILE = ROOT / "frontend" / "public" / "data" / "irradiance.json"

SENSOR = "Pinc"
STEP_SECONDS = 5
START = "06:00:00"
SAMPLES_PER_DAY = 16 * 3600 // STEP_SECONDS  # 06:00:00 … 21:59:55 -> 11 520
TS_FORMAT = "%Y-%m-%d %H:%M:%S"

# Días seleccionados tras inspeccionar los 62 archivos de julio y diciembre de 2025.
# La descripción del perfil es cualitativa: se deduce de la forma de la curva
# de irradiancia, no de un registro meteorológico.
SELECTED_DAYS = [
    {"date": "2025-07-13", "season": "Verano", "profile": "Cielo despejado"},
    {"date": "2025-07-12", "season": "Verano", "profile": "Nubosidad variable"},
    {"date": "2025-07-23", "season": "Verano", "profile": "Muy nuboso"},
    {"date": "2025-12-03", "season": "Invierno", "profile": "Cielo despejado"},
    {"date": "2025-12-22", "season": "Invierno", "profile": "Nubosidad variable"},
    {"date": "2025-12-10", "season": "Invierno", "profile": "Cubierto"},
]

METADATA = {
    "source": {
        "title": "Solar irradiance measurements from a network of pyranometers "
        "on the rooftop of ETSIDI-UPM (Madrid, Spain)",
        "author": "Oscar Perpiñán-Lamigueiro",
        "institution": "Universidad Politécnica de Madrid",
        "version": "1.1",
        "year": 2026,
        "doi": "10.5281/zenodo.20028942",
        "url": "https://zenodo.org/records/20028942",
        "license": "CC BY 4.0",
        "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
        "changes": "Selección de seis días completos del sensor Pinc; "
        "valores sin modificar, convertidos de CSV a JSON.",
    },
    "site": {
        "name": "Azotea de la ETSIDI, Universidad Politécnica de Madrid",
        "city": "Madrid, España",
        "latitude": 40.40539,
        "longitude": -3.70281,
        "timezone": "Europe/Madrid",
    },
    "sensor": {
        "id": SENSOR,
        "model": "Kipp & Zonen SMP-21A",
        "serial": "211533",
        "description": "Piranómetro sobre plano inclinado 30°",
        "tiltDegrees": 30,
        "quantity": "Irradiancia global sobre el plano inclinado",
        "unit": "W/m²",
    },
    "sampling": {
        "stepSeconds": STEP_SECONDS,
        "start": START,
        "samplesPerDay": SAMPLES_PER_DAY,
        "timeReference": "Hora local (Europe/Madrid)",
    },
}


class DataError(Exception):
    """Un archivo original no cumple los criterios de calidad."""


def read_day(date: str) -> list[float]:
    """Devuelve las 11 520 mediciones de ``Pinc`` de un día, validando la grilla temporal."""
    compact = date.replace("-", "")
    zip_path = RAW_DIR / f"rad_{compact[:6]}.zip"
    member = f"rad_{compact}.csv"
    if not zip_path.exists():
        raise DataError(f"No se encuentra {zip_path}")

    with zipfile.ZipFile(zip_path) as archive:
        with archive.open(member) as raw:
            reader = csv.reader(io.TextIOWrapper(raw, encoding="utf-8", newline=""))
            header = next(reader)
            if header[0] != "timestamp" or SENSOR not in header:
                raise DataError(f"{member}: cabecera inesperada {header}")
            column = header.index(SENSOR)
            rows = [(row[0], row[column]) for row in reader if row]

    if len(rows) != SAMPLES_PER_DAY:
        raise DataError(f"{member}: {len(rows)} registros, se esperaban {SAMPLES_PER_DAY}")

    expected = datetime.strptime(f"{date} {START}", TS_FORMAT)
    step = timedelta(seconds=STEP_SECONDS)
    values: list[float] = []
    for stamp, text in rows:
        if datetime.strptime(stamp, TS_FORMAT) != expected:
            raise DataError(f"{member}: se esperaba {expected:{TS_FORMAT}} y se leyó {stamp}")
        value = float(text)  # ValueError si no es numérico
        if value != value or value in (float("inf"), float("-inf")):
            raise DataError(f"{member}: valor no finito en {stamp}")
        values.append(value + 0.0)  # normaliza -0.0 -> 0.0 (mismo valor numérico)
        expected += step
    return values


def main() -> int:
    days = []
    for spec in SELECTED_DAYS:
        try:
            values = read_day(spec["date"])
        except DataError as error:
            print(f"ERROR: {error}", file=sys.stderr)
            return 1
        days.append({**spec, "values": values})
        print(
            f"{spec['date']}  {spec['season']:<8} {spec['profile']:<19}"
            f" n={len(values)}  min={min(values):7.1f}  max={max(values):7.1f} W/m²"
        )

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    with OUT_FILE.open("w", encoding="utf-8") as out:
        json.dump({**METADATA, "days": days}, out, ensure_ascii=False, separators=(",", ":"))
        out.write("\n")
    print(f"\nEscrito {OUT_FILE.relative_to(ROOT)} ({OUT_FILE.stat().st_size / 1024:.0f} kB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
