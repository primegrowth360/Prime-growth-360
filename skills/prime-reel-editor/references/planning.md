# Writing a great plan.json

The words in `words.txt` are numbered from 0. Every number in the plan refers to that list.

## Hook (`hook`)

- 2–6 words, taken from what the speaker says in the first sentences, in the same language and script.
- Choose the most curiosity-making phrase, not the greeting. "નમસ્તે મિત્રો" is a bad hook; "ડાયાબિટીસ ની સાચી દવા" is a good one.
- Never add claims, numbers or emojis the speaker did not say.

## Captions (`captions`)

- Cover every word once, in order, with no gaps: the first caption starts at 0, each next caption starts at the previous `last_word + 1`, and the last caption ends at the last index. `check` verifies this.
- Respect the style limit (`plan-guide.md`): lime 3 words, green 4, ribbon 5. Shorter is better.
- Break at natural phrase ends and pauses. Never split a name, number or "noun + its postposition" (e.g. keep "business માટે" together).
- `keyword_word`: the one word that carries the meaning (problem, number, result, emotion), as an index inside that caption. Use -1 for filler captions ("તો", "and so"). Keywords on about 60–80% of captions.
- For `ribbon`, the keyword becomes a big italic word: choose a short, strong one.

## B-roll (`broll`)

- Only where footage literally shows what is said: concrete nouns, actions, places, money, food, health, office, city.
- Each covers about 2.5–5 seconds of speech (check the start times). Never in the first 2 seconds, never overlapping, about 20–35% of the video in total. Use none for abstract talk or very short videos.
- `query`: an English stock search of 2–4 words that shows the idea.
  - Good: "doctor checking patient", "counting money", "indian street market", "woman jogging park".
  - Bad: "success", "motivation", "the thing he said".
- Without a Pexels or Pixabay key or a `--broll-folder`, B-roll is skipped. Plan it anyway: it does no harm.
- With a local folder, name the clips after what they show (e.g. `money-counting.mp4`); the clip names are matched against the query words.

## Zooms (`zooms`)

- 3–8 word indices where an important phrase starts: the reveal, the number, the call to action. At least 4 seconds apart.

## Music mood (`music_mood`)

One of `upbeat`, `calm`, `emotional`, `corporate`, `energetic`.
- Health or advice → `calm`.
- Business → `corporate`.
- Tips or lists → `upbeat`.
- Story or personal → `emotional`.
- Hype → `energetic`.

## Quick self-check before running `check`

1. Read the captions as the viewer would: does each one make sense on its own?
2. Is the keyword the word you would underline?
3. Does every B-roll query match the words under it?
