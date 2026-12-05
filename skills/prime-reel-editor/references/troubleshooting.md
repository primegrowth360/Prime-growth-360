# Errors and fixes

Read the `ERROR`, `FIX` or `WARN` line, find it below, fix the cause, then run the step again.

| Message (or part of it) | Cause | Fix |
|---|---|---|
| `Engine install nathi` | setup not run | `bash "$S/scripts/setup.sh"` |
| `FIX ffmpeg` / `FFmpeg ma aa features nathi` | FFmpeg missing or built without libass / libx264 | Run setup again. On Linux: `apt-get install -y ffmpeg`; on Mac: `brew install ffmpeg`. Or set `REEL_FFMPEG` / `REEL_FFPROBE` to a full build. |
| `Video file malti nathi` | wrong path | Use the absolute path; quote paths that contain spaces. |
| `Aa video ma audio nathi` | silent or video-only file | Ask for the original recording with sound. |
| `Video bahu nano che` | under 1 second | Ask for the full clip. |
| `Aa file ma video stream nathi` / `ffmpeg failed` on probe | not a video, or a broken download | Re-download; convert with `ffmpeg -i in -c:v libx264 -c:a aac out.mp4`. |
| `Transcription mate --srt ...` / `needs: srt` | no transcription key | Make an SRT for this exact video with a transcription tool, or ask the user. |
| `Offline transcription install nathi` | Whisper not installed | `bash "$S/scripts/setup.sh" --whisper` (needs Python 3.9+), or use an SRT. |
| `Whisper model '...' load na thayu` | model download blocked (no internet / proxy) or disk full | Allow `huggingface.co`, free disk space, or use an SRT. A smaller `--model small` downloads faster. |
| Whisper words badly spelled (Gujarati) | small model | Re-run `words` with `--model large-v3`, or fix the text with `captions` + `rerender`. |
| `API key khoti che` (ElevenLabs/OpenAI) | wrong key | Ask the user to check the key, or use an SRT. |
| `limit/credit puri thai gai (HTTP 429)` | out of API credit | Wait or top up; or use an SRT. |
| `Unknown style` | typo in `--style` | Use `lime`, `green` or `ribbon`. |
| `SRT file khali che athva format khoto che` | empty or wrong SRT format | It needs `1`, `00:00:00,000 --> 00:00:02,000`, then text, separated by blank lines. |
| `Video ma koi bolelo shabd na malyo` | transcription found no speech | Check `--lang`; the audio may be music only. Use an SRT. |
| `Silence kapya pachi koi shabd na bachya` | SRT times do not match the video | Use the SRT made for this video, or add `--no-cut`. |
| `FIX captions[...]: first_word ...` | gap or overlap in captions | Each caption must start at the previous `last_word + 1`. |
| `FIX ... shabd; vadhu ma vadhu N` | caption too long for the style | Split the caption. |
| `FIX broll[...]: pehli 2 second ...` / overlap | B-roll rule | Move it later or remove it. |
| `--plan mate pehla "words" command chalavo` | plan without a words run | Run `words` with the same `--input` and `--work`. |
| `--input ane words vado video ek j hova joie` | different input than the words run | Use the same file, or run `words` again. |
| `WARN ... B-roll ...` | no stock key or download failed | Fine to deliver without B-roll; tell the user. Use `--broll-folder` with their own clips. |
| `Video render atki gayu` | FFmpeg made no progress for 2 minutes | Run `render` again once. If it repeats: `--no-music --no-sfx` to isolate the problem, check the disk space and FFmpeg version with `doctor`. |
| `FIX QA: size ...` | not 1080×1920 | Should not happen; render again and report the bug. |
| `FIX QA: loudness ...` | very quiet or clipped source | Usually still fine. If the voice is quiet, use `--music-volume 0.3`. |
| `FIX QA: ... black screen` / `frozen` | the source itself has a black or frozen part | Check the source; cut it or tell the user. |
| `No space left on device` | disk full | Delete old `WORK` folders (`cache/` can be large). |

Captions look wrong on the contact sheet:
- **Boxes or broken letters:** the wrong `--lang` was used. Use `gu` for Gujarati, `hi` for Hindi. Fonts come with the skill.
- **Text too big or overflowing:** shorten that caption with `captions` + `rerender`.
- **Face cut off:** render again with `--framing blur`.
