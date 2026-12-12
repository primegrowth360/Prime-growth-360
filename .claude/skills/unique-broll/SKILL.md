---
name: unique-broll
description: Rule + log for B-roll in Prime Growth 360 reels. Every B-roll video and image must be NEW, never reused from an earlier reel and never repeated inside the same reel. Use whenever picking, downloading or placing B-roll (stock video, images, CGI) for any reel edit, and after rendering to log what was used.
---

# Unique B-roll (no repeats, ever)

The user's standing rule: **"B-roll images and B-roll videos don't repeat. We need different B-roll videos and images."**

## Rules
1. **Across reels:** never use a B-roll video or image that appears in `broll_used.json` (same folder). Every reel gets fresh footage.
2. **Inside one reel:** every B-roll slot gets a different clip. No clip appears twice in the same reel, not even in montages or as a background for the CTA / end card / blurred backdrop.
3. **Images count too:** photos (Wikimedia, Pexels, user-supplied) follow the same rule.
4. **Search wider, not reuse:** if the obvious clip is already used, search new, meaning-based terms (synonyms, the emotion, the object, the place) until a fresh clip fits. Only if nothing new fits, tell the user which line has no fresh clip and ask for footage; never silently reuse.
5. The user's **own footage** (their talking head, their products) is not B-roll and may appear as needed.

## Workflow
1. **Before searching:** load `broll_used.json` and build the exclusion set:
   ```python
   import json; used = json.load(open(".claude/skills/unique-broll/broll_used.json"))
   EXCLUDE_IDS = set(used["used_mixkit_video_ids"]); EXCLUDE_IMGS = set(used["used_wikimedia_images"])
   ```
2. **While searching:** drop any result whose id / file name is in the exclusion set, before previewing.
3. **Before rendering:** assert there are no duplicates in the reel's shot list:
   ```python
   ids = [shot_clip_id for each B-roll slot]; assert len(ids) == len(set(ids)), "duplicate B-roll in this reel"
   assert not (set(ids) & EXCLUDE_IDS), "B-roll already used in an earlier reel"
   ```
4. **After rendering:** append the new reel to `broll_used.json` (`by_reel` entry + the flat `used_*` lists) and commit it together with the reel.
5. In the reply to the user, say that all B-roll is new (and how many clips were used).

## Notes
- Mixkit clip id = the number at the end of the clip URL slug (e.g. `...-46755/` → 46755).
- Mixkit ids above ~100000 return 403 (not free) on this setup; pick older ids.


## Pinterest B-roll (automatic)
- Search + download: `python3 scripts/pin_broll.py OUT_DIR "keyword" "keyword" --n 6` (needs Pinterest hosts allowed in the environment).
- It skips ids already in `used_pinterest_ids`, keeps only clips >= 1000 px tall and >= 4 s, and writes `OUT_DIR/sheet.jpg` + `found.json`.
- Reject clips with watermarks, logos or big burned-in text; crop them out if possible.
- After rendering, append each used clip as `pin:<hash>` to `used_pinterest_ids` and to `by_reel[<reel>]`.
