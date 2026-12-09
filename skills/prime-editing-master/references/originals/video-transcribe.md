# Video Transcribe (offline Whisper via sherpa-onnx)

Turns a video or audio file into:
- `NAME.txt`: plain transcript, one phrase per line
- `NAME.srt`: subtitles timed to the speaker's phrases (from pause detection)

Works in the cloud workspace without Hugging Face access: the model comes from GitHub releases, which the workspace can reach.

## 1. Ask / decide (only if unclear)
- **Language** of the speech: `gu` Gujarati, `hi` Hindi, `en` English, `mr`, `ta`, `bn` and so on (any Whisper language code).
- **Task**: `transcribe` (same language as spoken) or `translate` (to English).
  - Gujarati: Whisper small writes Gujarati script poorly. Default to `translate` (English) unless the user asks for Gujarati script; then use the `medium` model and warn that accuracy is limited.
- If the user doesn't say, detect from a quick listen (try `translate` on the first 10 s) and state the choice.

## 2. Setup (once per session)
```bash
pip install --break-system-packages -q sherpa-onnx soundfile numpy
mkdir -p ~/models && cd ~/models
# small = fast, good for English/Hindi; medium = slower, better for Gujarati and other Indian languages
M=small   # or medium
[ -d sherpa-onnx-whisper-$M ] || (curl -sL -o w.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-$M.tar.bz2 && tar xjf w.tar.bz2 && rm w.tar.bz2)
which ffmpeg || echo 'ffmpeg missing: install it'
```
If the GitHub download is refused, say so plainly. Do not try other mirrors.

## 3. Write the script
Save this as `transcribe.py` in a scripts folder (not next to the input file):

```python
"""Transcribe / translate a video or audio file -> .txt + .srt (phrase-timed).
Usage: python3 transcribe.py INPUT --lang gu --task translate --out OUTBASE [--model small]
"""
import argparse, os, re, subprocess
import numpy as np, soundfile as sf, sherpa_onnx

ap = argparse.ArgumentParser()
ap.add_argument("input"); ap.add_argument("--lang", default="en")
ap.add_argument("--task", default="transcribe", choices=["transcribe", "translate"])
ap.add_argument("--model", default="small"); ap.add_argument("--out", default="transcript")
ap.add_argument("--models-dir", default=os.path.expanduser("~/models"))
a = ap.parse_args()

md = os.path.join(a.models_dir, f"sherpa-onnx-whisper-{a.model}")
wav = a.out + "_16k.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.input, "-vn", "-ac", "1", "-ar", "16000", wav], check=True)
audio, sr = sf.read(wav, dtype="float32")
dur = len(audio) / sr

# phrase boundaries from pauses
log = subprocess.run(["ffmpeg", "-i", wav, "-af", "silencedetect=n=-35dB:d=0.25", "-f", "null", "-"],
                     capture_output=True, text=True).stderr
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
speech, cur = [], 0.0
for s, e in zip(starts, ends + [dur] * (len(starts) - len(ends))):
    if s - cur > 0.2: speech.append((cur, s))
    cur = e
if dur - cur > 0.2: speech.append((cur, dur))
# merge tiny gaps, split anything over 25 s (Whisper window is 30 s)
phr = []
for s, e in speech:
    if phr and s - phr[-1][1] < 0.35 and e - phr[-1][0] < 12: phr[-1] = (phr[-1][0], e)
    else: phr.append((s, e))
final = []
for s, e in phr:
    while e - s > 25: final.append((s, s + 25)); s += 25
    final.append((s, e))

rec = sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=f"{md}/{a.model}-encoder.int8.onnx", decoder=f"{md}/{a.model}-decoder.int8.onnx",
    tokens=f"{md}/{a.model}-tokens.txt", language=a.lang, task=a.task, num_threads=os.cpu_count() or 2)
pad = np.zeros(int(0.3 * sr), np.float32)
rows = []
for s, e in final:
    seg = audio[max(0, int((s - 0.1) * sr)):int((e + 0.1) * sr)]
    st = rec.create_stream(); st.accept_waveform(sr, np.concatenate([pad, seg] + [pad] * 5)); rec.decode_stream(st)
    txt = st.result.text.strip()
    if txt: rows.append((s, e, txt)); print(f"[{s:6.2f}-{e:6.2f}] {txt}", flush=True)

def ts(t):
    h, r = divmod(t, 3600); m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)) % 1000:03d}"
with open(a.out + ".srt", "w", encoding="utf-8") as f:
    for i, (s, e, t) in enumerate(rows, 1): f.write(f"{i}\n{ts(s)} --> {ts(e)}\n{t}\n\n")
with open(a.out + ".txt", "w", encoding="utf-8") as f:
    f.write("\n".join(t for _, _, t in rows) + "\n")
os.remove(wav)
print("wrote", a.out + ".srt", a.out + ".txt")
```

## 4. Run
```bash
python3 transcribe.py /mnt/user-data/uploads/VIDEO.mp4 --lang gu --task translate --model small --out VIDEO_transcript
```
Speed: small runs at about real time on 2 CPUs; medium is about 3x slower. For files over 10 minutes, use small first, or run in the background and report progress.

## 5. Clean up the text (important)
Whisper output on Indian languages is rough. Before delivering:
1. Read the whole transcript once and fix obvious mishearings from context (brand names, numbers, product words). Keep the speaker's meaning; never invent content.
2. Mark lines you are unsure about with `[?]` in your reply, not in the file.
3. Keep the SRT timings as they are; only fix the text.

## 6. Deliver
- Send `.srt` and `.txt` with SendUserFile.
- In the reply (in the user's language, e.g. Gujarati): language and task used, number of lines, and which lines were uncertain.
- Offer next steps: burn the subtitles into the video (hand off to reel-subtitles-english for styled captions), or translate the transcript into another language.

## Notes
- Input can be any ffmpeg-readable video or audio: mp4, mov, mkv, mp3, m4a, wav.
- Very noisy audio: try `silencedetect=n=-30dB` instead of -35dB.
- Variable-frame-rate phone videos are fine: only the audio is used.