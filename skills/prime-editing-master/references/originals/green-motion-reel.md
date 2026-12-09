# Green Motion Reel

Turn a talking-head video (usually Hindi/Gujarati speech) into a premium creator reel in the green "doctor reel" style. Two variants:
- **Speaker mode**: speaker stays on screen, graphics layered on top.
- **Faceless mode** (default if user says "face invisible" / "full motion graphics"): a new full-screen 9:16 motion-graphics scene about every 3 s, voice only.

## Output spec
- 1080x1920, 9:16, source frame rate, H.264 CRF ~17, AAC 192k, +faststart.
- Never change or cut the spoken words. Keep the voice clear and loudest.

## Steps
1. **Probe** the video (ffprobe). If the device bridge is offline, work with uploads only and say so.
2. **Script + timings**: transcribe with the video-transcribe skill. If the video has burned-in captions, read them from frames, and get exact phrase start times from caption changes (e.g. a karaoke highlight box appearing or resetting).
3. **Burned-in captions**: remove them. Inpaint the highlight box and text, blur that strip with a feathered mask, and zoom slightly (about 1.12, anchored at the bottom) so the strip leaves the frame. Do not crop off the top of the head.
4. **Subtitles** (bottom, y about 1700): Hindi in Poppins Bold (Devanagari via the RAQM layout engine), white with the keyword in green #8BF34A; a smaller English translation line underneath. Pop in over 0.14 s.
5. **Scenes**: one per spoken phrase (about 3 s, never more than 5 s). Each scene has a clear purpose tied to the words:
   - Big gradient-green titles (lime to green with glow) plus a small white pill label in Hindi above them.
   - White note pills with an icon (red ✕ = don't, yellow ⚠ = warning, green ✓ = do, share arrow).
   - Numbered green cards (1, 2, 3) sliding in on each listed item, plus progress dashes.
   - A phone chat mockup on a green radial background for "ask / question" moments.
   - Simple vector illustrations drawn in code (cv2/PIL) related to the topic, animated (rotate, draw-in, colour change, smoke).
   - Prefer the user's real photos when they are provided.
6. **Backgrounds**: alternate deep-green radial / charcoal with green glow / bright lime, with soft drifting bokeh dots and light grain. Use dark titles on the lime background.
7. **Motion**: slow continuous push (about 3.5% per scene); back-ease pops; cross-zoom dissolve (0.24 s) between scenes.
8. **Flashes on every cut (~3 s)**: a soft white flash plus a warm light-leak sweep, alternating left and right (peak about 0.3 opacity, 0.3 s). Use a green #4AE37C flash for the 1–2 biggest beats (CTA / section change). Build the light leak from a wide pre-rendered strip and crop it, not with np.roll (np.roll leaves a seam).
9. **Top progress bar**: green, 8 px, full video length.
10. **Sound**:
    - Voice: highpass 70 Hz, gentle compression.
    - Music: an original synthesized upbeat lo-fi bed (about 104 BPM, I–V–vi–IV) or a user-supplied track, sidechain-ducked under the voice (sidechaincompress threshold 0.02, ratio 8), fade in and out.
    - A different SFX on every cut, matched to the content: swoosh, sparkle chime, swipe, sizzle, boom, riser into the green flash, notification ding for chat, shutter for checklists, impact for the finale. Quiet pops (gain about 0.07) for card entries.
    - alimiter 0.93; aim for about −16 LUFS.
11. **QC before delivering**: render, then check stills from every scene and from each transition (flash peak and decay) for text overlap, seams, the face being covered (speaker mode) and subtitle readability. Check loudness with ebur128.
12. **Deliver** with SendUserFile and give a short summary listing each scene and its sound effect.

## Rules
- No stock or random visuals; every graphic must illustrate the words spoken at that moment.
- Any added chat questions or English translations are illustrative; tell the user so.
- Ask for a name and title if a name card is wanted; never invent them.
- No copyrighted music, characters or logos.