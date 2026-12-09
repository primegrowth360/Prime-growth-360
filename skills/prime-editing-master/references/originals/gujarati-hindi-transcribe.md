# Gujarati / Hindi / English Transcribe

Turns any video or audio file into:
- `NAME_Gujarati.srt` + `.txt` (or `_Hindi` / `_English`, depending on the spoken language): native script, timed to phrases
- `NAME_English.srt` + `.txt`: English translation with the same timings

Everything runs offline in the cloud workspace. The model comes from GitHub releases, which the workspace can reach.

Reply to the user in their language (Gujarati if they write Gujarati), short and friendly. Do all the work yourself and never ask the user to run commands.

## Key lesson (why this skill exists)
Whisper (sherpa-onnx, int8) **cannot write Gujarati script**. With `--lang gu` it outputs junk (Bengali/Telugu letters, repeated syllables).
The fix: run **`--lang hi`** on Gujarati speech. Whisper then writes the Gujarati words correctly by sound, in Devanagari letters (e.g. `आज समय बाडक ने वारम वर इक ज प्रश्ण न पूछो`). Then:
1. Convert Devanagari to Gujarati script (Unicode offset, script below).
2. Read every line and rewrite it as correct Gujarati from context (e.g. `બાડક` -> `બાળક`, `પ્રશ્ણ` -> `પ્રશ્ન`, `શે/સે` -> `છે`).
3. Write the English translation yourself from the cleaned text. It is more accurate than Whisper's translate task.

For Hindi speech, use `--lang hi` directly. For English, use `--lang en`.

## 1. Decide
- Spoken language: listen first. Take a frame and transcribe the first 10 s in short phrases with `hi`. If the words are Gujarati (છે, તમારું, બાળક...), treat it as Gujarati.
- Default outputs: native script + English. Don't ask unless the user wants only one.

## 2. Setup (once per session, about 3 min)
```bash
pip install --break-system-packages -q sherpa-onnx soundfile numpy
mkdir -p ~/models && cd ~/models
M=medium   # medium is needed for Indian languages; small only for quick English
[ -d sherpa-onnx-whisper-$M ] || (curl -sL -o w.tar.bz2 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-$M.tar.bz2 && tar xjf w.tar.bz2 && rm w.tar.bz2)
which ffmpeg || echo 'ffmpeg missing'
```
If the GitHub download is refused, say so plainly. Don't try other mirrors.

## 3. Script
Save as `~/scripts/transcribe.py`, not next to the input file.

```python
"""python3 transcribe.py INPUT --lang hi --out OUTBASE [--model medium] [--to-gujarati]"""
import argparse, os, re, subprocess, json
import numpy as np, soundfile as sf, sherpa_onnx

ap = argparse.ArgumentParser()
ap.add_argument("input"); ap.add_argument("--lang", default="hi")
ap.add_argument("--task", default="transcribe", choices=["transcribe", "translate"])
ap.add_argument("--model", default="medium"); ap.add_argument("--out", default="transcript")
ap.add_argument("--models-dir", default=os.path.expanduser("~/models"))
ap.add_argument("--to-gujarati", action="store_true", help="convert Devanagari output to Gujarati letters")
a = ap.parse_args()

def deva_to_guj(s):
    s = s.replace('़', '')            # drop nukta (ज़ -> જ, ड़ -> ડ)
    out = []
    for ch in s:
        c = ord(ch)
        out.append(chr(c + 0x180) if 0x0900 <= c <= 0x097F and c not in (0x0964, 0x0965) else ch)
    return ''.join(out).replace('।', '.')

md = os.path.join(a.models_dir, f"sherpa-onnx-whisper-{a.model}")
wav = a.out + "_16k.wav"
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", a.input, "-vn", "-ac", "1", "-ar", "16000", wav], check=True)
audio, sr = sf.read(wav, dtype="float32"); dur = len(audio) / sr

# phrase boundaries from pauses
log = subprocess.run(["ffmpeg", "-i", wav, "-af", "silencedetect=n=-35dB:d=0.25", "-f", "null", "-"], capture_output=True, text=True).stderr
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
speech, cur = [], 0.0
for s, e in zip(starts, ends + [dur] * (len(starts) - len(ends))):
    if s - cur > 0.2: speech.append((cur, s))
    cur = e
if dur - cur > 0.2: speech.append((cur, dur))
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
    st = rec.create_stream()
    st.set_option("max_tokens_per_second", "12")      # stops endless loops, keeps long phrases whole
    st.accept_waveform(sr, np.concatenate([pad, seg] + [pad] * 5)); rec.decode_stream(st)
    txt = re.sub(r"(.{2,12}?)\1{3,}", r"\1", st.result.text.strip())   # collapse runaway repeats
    if a.to_gujarati: txt = deva_to_guj(txt)
    if txt: rows.append(dict(start=round(s, 2), end=round(e, 2), text=txt)); print(f"[{s:6.2f}-{e:6.2f}] {txt}", flush=True)
json.dump(rows, open(a.out + "_raw.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
os.remove(wav); print("wrote", a.out + "_raw.json")
```

## 4. Run
```bash
# Gujarati speech
python3 ~/scripts/transcribe.py /mnt/user-data/uploads/VIDEO.mp4 --lang hi --to-gujarati --out VIDEO
# Hindi speech
python3 ~/scripts/transcribe.py /mnt/user-data/uploads/VIDEO.mp4 --lang hi --out VIDEO
```
- Speed: medium runs at about 1 minute of compute per 15-20 s of speech on 2 CPUs. Use a long timeout.
- For files over 3 minutes, run it in the background and poll the output.
- Never run `--lang gu` on a whole 10+ s chunk. It loops and can take over 5 minutes.

## 5. Clean up (the most important step)
1. Read `_raw.json`. Rewrite each line as correct, natural text in the spoken language. Keep the meaning, and fix spellings from context:
   - Common Gujarati fixes: `બાડક` -> `બાળક`, `સે/શે/શૈ` -> `છે`, `કેતલૂ` -> `કેટલું`, `વધારે` stays `વધારે`, `તકલી` -> `તકલીફ`, `પરિક્સા` -> `પરીક્ષા`, `પ્રશ્ણ/પ્રસ્ને` -> `પ્રશ્ન/પ્રશ્નો`, `મુખલો` -> `મોકલો`, `ધોરણ દસ` -> `ધોરણ 10`.
   - Never invent content the speaker didn't say.
2. Write the English translation of every cleaned line yourself.
3. Note lines you're unsure about. Tell the user in your reply, never inside the files.
4. Keep the timings as they are.

## 6. Write the files
```python
def ts(t):
    h, r = divmod(t, 3600); m, s = divmod(r, 60)
    return f"{int(h):02d}:{int(m):02d}:{int(s):02d},{int(round((s % 1) * 1000)) % 1000:03d}"
# rows = [(start, end, native_text, english_text), ...]
for name, k in [(base + "_Gujarati", 2), (base + "_English", 3)]:
    with open(name + ".srt", "w", encoding="utf-8") as f:
        for i, r in enumerate(rows, 1): f.write(f"{i}\n{ts(r[0])} --> {ts(r[1])}\n{r[k]}\n\n")
    with open(name + ".txt", "w", encoding="utf-8") as f:
        f.write("\n".join(r[k] for r in rows) + "\n")
```
Use `_Hindi` instead of `_Gujarati` for Hindi speech. Delete the temporary `_raw.json` and wav files.

## 7. Deliver
- Send all `.srt` and `.txt` files with SendUserFile in one call.
- In the reply, in the user's language:
  - the language detected and the number of lines
  - a 2-3 line summary of what the speaker says
  - that the Gujarati text was written from Hindi-mode output and cleaned by hand, plus which lines to double-check
- Offer next steps: burn the subtitles onto the video, or edit the video into a reel.

## Notes
- Any ffmpeg-readable input works: mp4, mov, mkv, mp3, m4a, wav.
- Noisy audio: use `silencedetect=n=-30dB`.
- Background music in the clip lowers accuracy. Mention it if the output looks weak.
- Other Indian languages written in their own script (Marathi uses Devanagari, so `--lang mr` or `hi` works as-is). For Bengali or Tamil, try their own code first with short phrases and check the output.