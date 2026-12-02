# Prime Growth 360: project notes for Claude

## Video editing rules (user preferences)
- **B-roll never repeats.** Every reel must use different B-roll videos and images: never reuse a clip or image from an earlier reel, and never use the same clip twice inside one reel. Before choosing B-roll, read `.claude/skills/unique-broll/broll_used.json` and exclude everything listed; after rendering, append the new reel's clips to it. Follow the `unique-broll` skill (`.claude/skills/unique-broll/SKILL.md`).
