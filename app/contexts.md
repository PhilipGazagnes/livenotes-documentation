# Contexts: versions of a song

**Status:** Design, validated in the brainstorm (2026-12-06 to 2026-12-13), refined by the prototypes (from 2026-12-20). Not built yet.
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
- **Chord display: "Show chords as: Capo shapes | Real chords"** (relative for guitarists, absolute for bass/keys).
  The user's preferred one is in User settings and applies each time a song opens. The same choice in the song menu is
  temporary; the app then offers to make it the preference, with "Don't ask me again".
  When a context's key moves, the app can suggest moving its capo by the same amount.
- **The capo can be moved temporarily** in the song menu (frets 0 to 8), by anyone, without the editing flag. It changes
  the shapes, never the sounding key. It is off when showing real chords. This capo and the chord display go back to
  the context's capo and the user's preference when the song is reopened or the context changes.
- **Custom fields and the name belong to the project context:** renaming the context, or adding, renaming or removing a
  field, changes it in all songs that have that context. Removing a field warns first.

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
- The library reference is read-only. Its 3 dots open a **"Copy to edit"** dialog, which creates a **local context and a
  local copy of the SongCode**. "All contexts" never changes the community library's SongCode.

### Screens (decided for prototype 01, 2026-12-20)
- The song opens in a full-screen drawer from the left, without header or close button. A 3-dot button (bottom right on
  mobile, top right on desktop) opens the **song menu**: contexts, then capo.
- Drawers have no close button: browser Back or Esc closes the top one.
- Tapping a context shows it, closes the menu and confirms with a toast. If it has a capo, "Capo N" pops in the center,
  then moves beside the 3 dots.
- A context's 3 dots open its form on top. Adding, editing, copying and reordering contexts need the **editing flag**:
  without it, the app asks "Start editing this project?" first.
- The project's contexts list is in the menu, under Tags.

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
