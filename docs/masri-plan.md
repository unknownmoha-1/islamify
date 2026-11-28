# Learn Egyptian Arabic (Masri) — plan

## What the research supports
| Method | Evidence | How the app uses it |
|---|---|---|
| **Spaced retrieval practice** (recall, not re-reading; spread over days) | Strong — repeated L2 vocabulary studies; spacing wins on delayed tests, massed review doesn't stick | Every phrase you learn enters a review queue (same scheduler as Memorize). Reviews make you *produce* or *understand* it, never just look at it |
| **Comprehensible input, listening first** | Widely used (Krashen; LingQ, Pimsleur); Arabic script slows early reading, so ear first | Every phrase and dialogue has Egyptian audio; each unit ends with a short dialogue you listen to before reading |
| **Shadowing** (repeat right after a native speaker) | Promising: improves fluency, intelligibility and rhythm; weak on single sounds | "Say it" step: hear it, then say it — the phone's ar-EG recognizer checks you word by word |
| **Chunks / high-frequency phrases first** | Phrases used in real situations beat isolated word lists for early speaking | Course is built from ~170 everyday phrases in 13 situations, not word lists |
| **Speaking practice with feedback** | Output + corrective feedback helps accuracy | AI tutor that only speaks Egyptian at your level, role-plays situations, and corrects you gently |

## Your shortcut
You already read Qur'anic Arabic, so the script is free. The main job is learning **how Masri changes Fusha**:
ق→ء (qalb → 'alb), ج→g, ث→t/s, ذ→d/z, negation ما…ش, future حـ/هـ, present بـ, question words at the end (rayeh fein?).
These rules are a lesson of their own ("Fusha → Masri").

## Daily loop (10–15 min)
1. Review due phrases (listen → meaning, English → say it)
2. 3–5 new phrases: listen ×2 → shadow → recall
3. Unit dialogue: listen without text, then with text
4. Optional: 5-minute chat with the tutor

## Build
- Lives inside Islamify (More → Learn Egyptian Arabic). Reuses voice checking, spaced review, AI worker and live updates.
- Audio: Egyptian-accent voice from the AI worker (Gemini TTS), cached at the edge and on the phone.
- Speech check: phone recognizer in `ar-EG`.
- Script: Arabic with optional Franco ("3arabizi") and English.
