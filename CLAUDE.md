# Prime Growth 360: project notes for Claude

## Video editing rules (user preferences)
- **B-roll never repeats.** Every reel must use different B-roll videos and images: never reuse a clip or image from an earlier reel, and never use the same clip twice inside one reel. Before choosing B-roll, read `.claude/skills/unique-broll/broll_used.json` and exclude everything listed; after rendering, append the new reel's clips to it. Follow the `unique-broll` skill (`.claude/skills/unique-broll/SKILL.md`).

## MASTER VIDEO EDITING RULES (user, mandatory for every video)
1. **Text position locked**: captions stay in one fixed position for the whole video (same centre, alignment, spacing). No sliding, no jumping, no random moves. Follow the script and the reference layout.
2. **Script-based B-roll about every 3 s**: analyse the full script first; a new, relevant B-roll visual about every 3 s that shows exactly what is being said. No random, irrelevant or repeated footage (see the unique-broll rule). Speaker stays the main focus.
3. **Beats and SFX about every 3 s**: clean, subtle, professional sound effects synced to cuts, B-roll changes, key words and animations. Every major visual change gets audio support. Never irritating or excessive.
4. **Background music always**: matched to topic and energy, always under the voice; voice clarity comes first; smooth professional mix.
5. **Final QC before export**: text never shifted; edit follows the script; B-roll about every 3 s; SFX about every 3 s and in sync; music present; voice clear; no unnecessary effects; no random footage; no missing audio; no accidental cuts or text movement.

## AD CREATIVE RULES (user, mandatory for every ad / reel)
1. **Open with Indian / Gujarati doctors** (or the client's real audience) in the first seconds: the people shown are the people the ad reaches.
2. **B-roll strictly from the script**: every clip shows exactly what the voice and caption say at that moment. No generic or loosely related footage (no foreign-looking stock when the topic is Indian/Gujarati).
3. **Premium HD B-roll from Pinterest** (`scripts/pin_broll.py`): clean clips only, no watermarks, logos or burned-in text; check a preview sheet before use.
4. **Text = voice**: captions appear exactly when the words are spoken; B-roll changes with the text.
5. **Smooth transitions** (soft crossfade / zoom blend), not hard random cuts.
6. **Beats + SFX about every 3 s**, always with **background music** under the voice.
7. **Ads = movie-trailer feel**: cinematic grade, trailer hits/risers/booms on key lines, an inspiring tone for the target audience (e.g. doctors).
8. **QC before render** (caption vs voice, B-roll vs words, no text on faces) and again after render (sync, loudness, black/frozen frames).
