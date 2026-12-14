# Contexts: versions of a song

**Status:** Design, validated in the brainstorm (2026-12-06 to 2026-12-13). Not built yet.
**Plan:** GitHub epic [livenotes-app#50](https://github.com/PhilipGazagnes/livenotes-app/issues/50), stories #51–#62.
**Prototypes:** [`prototypes/context-ux/`](prototypes/context-ux/index.html). No development starts until they are validated (#51).
**Decision record:** ADR-023 (to write, #52).

## Why

One song is played in several versions: *studio*, *with John*, *with Jessica* (higher key, a bit slower). Today the
chart has to be rewritten, or the difference lives in loose notes. A **context** describes one version of a song:
its key, base BPM, capo and any custom fields. The SongCode is written once; the context turns it into what each
musician needs to see.

Notes go away: contexts and SongCodes cover what notes did, in a cleaner way.

**Principles**
- Musicians, from beginners to pros, describe the same thing differently. Where that happens, show every form.
- Writing a song stays easy. **SongCode is the foundation**, written the way its author plays it. SongCode + context
  = computed information, and the UI hides the arithmetic.

## The model

### SongCode
- Real chords, written however the author likes: sounding chords, or capo shapes with `@capo`.
- **New meta `@key`** (e.g. `@key Bm`): the key the chart is written in. Stated by the user, never guessed (MVP).
  A song without `@key` still displays as written, but contexts can't transpose it, and the app prompts
  "set the key". It is not a converter error.
- **`@original` and the song-wide `@bpm` are removed.** The computed `pitch` in the JSON `meta` goes too.
- **Section tempo changes become multipliers** of the context's base BPM: `@bpm x1.17`, `x2`, `x0.73`.
- **A song can have several SongCodes**, each with a short label ("Original", "Simplified").

### Context
- Belongs to a **song in a project** (`library_songs`). It holds: **key** (absolute, e.g. "F", never a delta),
  **base BPM**, **capo**, **reference flag**, **which SongCode it uses**, and **custom field values**. Nothing else.
- **Project context list.** A project keeps a list of named contexts ("Studio", "With Jessica", "Karaoke"). Each one
  defines its **custom fields** (text only for now; e.g. Karaoke: *Pattern 1*, *Pattern 1 var*, *Pattern 2*,
  *Pattern 2 var*, *Comment*). The list is only a shortcut: a song gets a context only when one is added to it
  explicitly, and songs don't need every context on the list.
- **Order is per song**, set by the user (drag and drop, to be confirmed by the prototype). The first context is the
  active one when the song opens. Switching is one tap.
- **The key is shown three ways:** *in the key of X* · *first note = X* · *±N semitones from the reference*.
- **Chord display is a user preference:** relative (capo shapes, for guitarists) or absolute (sounding, for bass/keys).
  When a context's key moves, the app can suggest moving its capo by the same amount.

### Reference
One reference context per song, flagged, whatever its name. Deltas are measured from it. The reference that applies is,
in order:
1. the project song's own reference;
2. otherwise the **community library song's reference**, read live and shown read-only, **pinned at the top**, not
   movable, and the context that opens first;
3. otherwise (song not in the library) the first context created; the user can move the flag later;
4. no context at all: no deltas; the song shows the key its SongCode is written in.

Whoever can edit the community library can edit its contexts.

### Editing a SongCode from a context
- Saving asks **"apply to all contexts, or just this one?"**. *All* updates that SongCode for every context using it.
  *Just this one* saves a new copy of the SongCode, used only by this context.
- Editing while on the read-only library reference creates a **local copy of the SongCode and a local context**.

### Import and push
- **Import from the community library:** pick which contexts to bring. They are **always copied, never linked**.
- **Push to another project (incl. the community):** carries the song, the contexts the pusher **offers**, and the
  SongCodes those contexts use. It creates a **pending request**. An editor of the target project reviews it, **picks
  which offered contexts to keep**, and accepts or rejects it. On accept: if the target already has the song, the
  contexts (and their SongCodes) are added to it; otherwise the song is created.
- **Name matching:** an offered context matches the target's context of the same name when the custom fields are the
  same. Same name with different fields: the user renames it first ("import as…"). A new name is added to the target's
  project list.
- **Bulk push** (select many songs → push) and **bulk approve**.
- This replaces today's note push, which is direct and has no review (`push_note_to_project`, migrations 042–043).

### Public libraries
The public library editor picks tags (as today) **and a context**. Tapping a song on the public page shows a
**lyrics-only view of the SongCode that context uses**. A tagged song without that context is listed without lyrics.

### How the numbers fit together
- Sounding key of the chart = SongCode `@key` + SongCode `@capo`.
- Transposition for a context = context key − sounding key of the chart.
- Absolute chords shown = written chords + SongCode capo + transposition.
- Relative chords shown = absolute chords − context capo.
- Delta shown = context key − reference context key.
- Section BPM = context base BPM × section multiplier.

## Rejected alternatives
- **Chords as degrees in SongCode** (Nashville numbers, or 12 semitone levels). Harder for people to read; real chords
  plus `@capo` already give everything needed to compute the key and transpose.
- **Marking the key chord with a star** (`[*Bm]4`) instead of `@key`. Needs rules for no star, several stars, and
  stars in patterns that are never played. A stated `@key` is simpler.
- **Storing a context's key as a delta** from the reference. Musicians can read and check "in the key of F"; deltas
  are computed, so fixing the reference never changes another context's key.
- **Linking imported contexts** to the library instead of copying them. Imports are always copies.
- **Guessing the key** from the chords or from `@original`. `@original` is unrelated to the written key; the user
  states `@key` (suggestions may come later).

## What exists today
- `library_songs (project_id, song_id)` is the "song in a project" row. Notes hang off it; contexts and SongCodes will too.
- Notes (`notes`, migration 013) are typed: `songcode`, `lyrics`, `looper`, `youtube`, `image`, `video`, `audio`,
  `tablature`, `plain_text`, … The public page reads `songcode` and `lyrics` notes (migration 026).
- Push copies one note directly (`push_note_to_project`, `PushNoteDrawer.vue`). `note_push_requests` is only an audit
  log since migration 043. The approval flow in `livenotes-documentation/app/projects-and-users.md` is out of date.
- Project writes are guarded by the editing flag (ADR-011, ADR-021) and read from the local copy (ADR-020): new tables
  need both.
