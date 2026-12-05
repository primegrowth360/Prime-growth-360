#!/usr/bin/env python3
"""Offline transcription with faster-whisper: video/audio -> word timings JSON (+ SRT).

    python transcribe.py --input audio16k.wav --lang gu --out words.json [--model medium] [--srt out.srt]

--input must be a 16 kHz mono 16-bit WAV (reel.js makes it with FFmpeg), so no
PyAV decoding is needed (PyAV versions often break faster-whisper's own decoder).

Output JSON: [{"text": "...", "start": 0.0, "end": 0.4, "brk": true?}, ...]
brk marks the last word of a spoken sentence/segment (caption break hint).
The model is downloaded once (from Hugging Face) and cached.
"""
import argparse
import json
import sys
import wave

DEFAULT_MODEL = {"en": "small"}  # Gujarati / Hindi need a bigger model for usable accuracy


def fmt(t):
    ms = int(round(t * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02}:{m:02}:{s:02},{ms:03}"


def load_wav(path):
    import numpy as np
    with wave.open(path, "rb") as w:
        if w.getframerate() != 16000 or w.getnchannels() != 1 or w.getsampwidth() != 2:
            raise ValueError("WAV must be 16 kHz mono 16-bit")
        data = w.readframes(w.getnframes())
    return np.frombuffer(data, dtype=np.int16).astype(np.float32) / 32768.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--lang", default="gu")
    ap.add_argument("--model", default=None)
    ap.add_argument("--out", required=True)
    ap.add_argument("--srt", default=None)
    a = ap.parse_args()

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("ERROR: faster-whisper install nathi. Chalavo: bash scripts/setup.sh --whisper", file=sys.stderr)
        return 3

    model_name = a.model or DEFAULT_MODEL.get(a.lang, "medium")
    print(f"Whisper model: {model_name} ({a.lang})", file=sys.stderr)
    try:
        model = WhisperModel(model_name, device="cpu", compute_type="int8")
    except Exception as e:  # download blocked, disk full, bad name
        print(f"ERROR: Whisper model '{model_name}' load na thayu: {e}", file=sys.stderr)
        return 4

    try:
        audio = load_wav(a.input)
    except Exception as e:
        print(f"ERROR: audio vanchayu nahi: {e}", file=sys.stderr)
        return 6
    segments, info = model.transcribe(
        audio,
        language=a.lang,
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
        condition_on_previous_text=False,
    )
    words = []
    cues = []
    for seg in segments:
        seg_words = []
        for w in seg.words or []:
            text = (w.word or "").strip()
            if not text:
                continue
            start = max(0.0, float(w.start))
            end = max(start + 0.05, float(w.end))
            seg_words.append({"text": text, "start": round(start, 3), "end": round(end, 3)})
        if not seg_words:
            continue
        seg_words[-1]["brk"] = True
        words.extend(seg_words)
        cues.append((seg_words[0]["start"], seg_words[-1]["end"], " ".join(w["text"] for w in seg_words)))
        print(f"  {seg_words[-1]['end']:.1f}s", file=sys.stderr)

    # Keep times increasing (Whisper sometimes overlaps a word by a few ms).
    for i in range(1, len(words)):
        if words[i]["start"] < words[i - 1]["end"]:
            words[i]["start"] = words[i - 1]["end"]
            words[i]["end"] = max(words[i]["end"], words[i]["start"] + 0.05)

    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False)
    if a.srt:
        with open(a.srt, "w", encoding="utf-8") as f:
            for i, (s, e, t) in enumerate(cues, 1):
                f.write(f"{i}\n{fmt(s)} --> {fmt(e)}\n{t}\n\n")
    print(f"Words: {len(words)}", file=sys.stderr)
    if not words:
        print("ERROR: Video ma koi bolelo shabd na malyo (no speech found).", file=sys.stderr)
        return 5
    return 0


if __name__ == "__main__":
    sys.exit(main())
