#!/usr/bin/env python3
"""Render sampled instrument presets from a GM SoundFont.

Usage:
    python3 scripts/render-samples.py /path/to/SoundFont.sf2

Requirements: `fluidsynth`, `ffmpeg`, and the `midiutil` Python package.

For each preset it renders the SoundFont one note at a time across C2..C6
(every 3 semitones), normalizes loudness, strips leading and trailing silence,
and writes a mono 16-bit 44.1 kHz .wav. Leading silence below -60 dB is trimmed
so every transient starts at 0 ms, which removes the perceived lag on sustained
Pads and Organs. It then regenerates the TypeScript sample manifest.
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

# id, GM program (0-based), render length in seconds
PRESETS = [
    ("keys", 4, 4.0),  # Electric Piano 1
    ("pad", 89, 8.0),  # Warm Pad
    ("organ", 16, 6.0),  # Drawbar Organ
    ("pluck", 46, 3.0),  # Harp
]

NOTE_START = 36  # C2
NOTE_END = 84  # C6
NOTE_STEP = 3

SAMPLE_RATE = 44100
TARGET_LUFS = -16.0
TRUE_PEAK = -1.5
LOUDNESS_RANGE = 11.0
FADE_SECONDS = 0.15
# Anything quieter than this at the very start is removed so attacks hit at 0 ms.
LEAD_SILENCE_DB = -60.0
TAIL_SILENCE_DB = -50.0

ROOT = Path(__file__).resolve().parent.parent
ASSETS_DIR = ROOT / "assets" / "sounds"
MANIFEST_PATH = ROOT / "src" / "features" / "playback" / "samples" / "manifest.ts"


def die(message: str) -> None:
    print(f"error: {message}", file=sys.stderr)
    sys.exit(1)


def check_dependencies() -> None:
    missing = []
    if shutil.which("fluidsynth") is None:
        missing.append("fluidsynth")
    if shutil.which("ffmpeg") is None:
        missing.append("ffmpeg")
    try:
        import midiutil  # noqa: F401
    except ImportError:
        missing.append("midiutil (pip)")

    if not missing:
        return

    print("error: missing required tools: " + ", ".join(missing), file=sys.stderr)
    print("", file=sys.stderr)
    print("Install instructions:", file=sys.stderr)
    print(
        "  macOS:         brew install fluid-synth ffmpeg && pip install midiutil",
        file=sys.stderr,
    )
    print(
        "  Debian/Ubuntu: sudo apt install fluidsynth fluid-soundfont-gm ffmpeg && pip install midiutil",
        file=sys.stderr,
    )
    print(
        "  Fedora:        sudo dnf install fluidsynth fluid-soundfont-gm ffmpeg && pip install midiutil",
        file=sys.stderr,
    )
    print(
        "  Windows:       winget install FluidSynth.FluidSynth Gyan.FFmpeg && pip install midiutil",
        file=sys.stderr,
    )
    sys.exit(1)


def render_note(
    sf2: Path, program: int, midi_note: int, seconds: float, workdir: Path
) -> Path:
    """Render one sustained note to a temporary WAV using fluidsynth."""
    from midiutil import MIDIFile

    midi = MIDIFile(1)
    track = 0
    channel = 0
    # Tempo 60 => 1 beat == 1 second, so duration in beats == seconds.
    midi.addTempo(track, 0, 60)
    midi.addProgramChange(track, channel, 0, program)
    midi.addNote(track, channel, midi_note, 0, seconds, 100)

    mid_path = workdir / f"{program}_{midi_note}.mid"
    with mid_path.open("wb") as handle:
        midi.writeFile(handle)

    wav_path = workdir / f"{program}_{midi_note}.wav"
    try:
        subprocess.run(
            [
                "fluidsynth",
                "-ni",
                "-r",
                str(SAMPLE_RATE),
                "-F",
                str(wav_path),
                str(sf2),
                str(mid_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
    except subprocess.CalledProcessError as error:
        stderr = error.stderr.decode("utf-8", errors="replace") if error.stderr else ""
        die(f"fluidsynth failed for MIDI {midi_note}:\n{stderr}")

    return wav_path


def encode_wav(wav_path: Path, out_path: Path) -> None:
    """Normalize, strip leading/trailing silence, fade out, encode mono WAV."""
    out_path.parent.mkdir(parents=True, exist_ok=True)

    # loudnorm runs first: it can introduce a few samples of latency, which the
    # following silenceremove then removes. Reversing lets us trim the tail and
    # apply the fade-out as a fade-in, then reverse back.
    filter_chain = (
        f"loudnorm=I={TARGET_LUFS}:TP={TRUE_PEAK}:LRA={LOUDNESS_RANGE},"
        f"silenceremove=start_periods=1:start_duration=0:start_threshold={LEAD_SILENCE_DB}dB:detection=peak,"
        "areverse,"
        f"silenceremove=start_periods=1:start_duration=0.05:start_threshold={TAIL_SILENCE_DB}dB:detection=peak,"
        f"afade=t=in:st=0:d={FADE_SECONDS},"
        "areverse"
    )

    try:
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(wav_path),
                "-af",
                filter_chain,
                "-ac",
                "1",
                "-ar",
                str(SAMPLE_RATE),
                "-c:a",
                "pcm_s16le",
                str(out_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
        )
    except subprocess.CalledProcessError as error:
        stderr = error.stderr.decode("utf-8", errors="replace") if error.stderr else ""
        die(f"ffmpeg failed for {out_path.name}:\n{stderr}")


def write_manifest(rendered: dict[str, dict[int, Path]]) -> None:
    """Generate the TypeScript manifest of require()d sample assets."""
    manifest_dir = MANIFEST_PATH.parent

    lines = [
        "// AUTO-GENERATED by scripts/render-samples.py — do not edit by hand.",
        'import type { SoundId } from "@/features/progression/types";',
        "",
        'import type { SampleMap } from "./types";',
        "",
        "export const SAMPLES: Record<SoundId, SampleMap> = {",
    ]

    for preset_id, _program, _seconds in PRESETS:
        lines.append(f"  {preset_id}: {{")
        for note in sorted(rendered.get(preset_id, {})):
            relative = os.path.relpath(rendered[preset_id][note], manifest_dir)
            relative = relative.replace(os.sep, "/")
            if not relative.startswith("."):
                relative = "./" + relative
            lines.append(f'    {note}: require("{relative}"),')
        lines.append("  },")

    lines.append("};")
    lines.append("")

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text("\n".join(lines), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Render sampled presets from a GM SoundFont."
    )
    parser.add_argument("sf2", type=Path, help="Path to a .sf2 SoundFont file")
    args = parser.parse_args()

    check_dependencies()

    sf2 = args.sf2.expanduser().resolve()
    if not sf2.exists():
        die(
            f"SoundFont not found: {sf2}\n"
            "Download a General MIDI SoundFont (e.g. FluidR3_GM.sf2 or "
            "MuseScore_General.sf2) and pass its path."
        )

    rendered: dict[str, dict[int, Path]] = {}

    with tempfile.TemporaryDirectory(prefix="render-samples-") as tmp:
        workdir = Path(tmp)
        for preset_id, program, seconds in PRESETS:
            rendered[preset_id] = {}
            print(f"Rendering preset '{preset_id}' (program {program}, {seconds:g}s)")
            for midi_note in range(NOTE_START, NOTE_END + 1, NOTE_STEP):
                wav_path = render_note(sf2, program, midi_note, seconds, workdir)
                out_path = ASSETS_DIR / preset_id / f"{midi_note}.wav"
                encode_wav(wav_path, out_path)
                rendered[preset_id][midi_note] = out_path
                print(f"  MIDI {midi_note:3} -> {out_path.relative_to(ROOT)}")

    write_manifest(rendered)

    total_bytes = sum(
        path.stat().st_size for files in rendered.values() for path in files.values()
    )
    count = sum(len(files) for files in rendered.values())
    print("")
    print(f"Rendered {count} samples ({total_bytes / 1_000_000:.2f} MB).")
    print(f"Manifest written to {MANIFEST_PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
