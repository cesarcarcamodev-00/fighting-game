# Skybreak (prototype)

A third-person arena fighter: movement, flight, a light and heavy combo, and counters.

```
npm install
npm run dev      # play
npm run dev:phone  # play from a phone on the same Wi-Fi
npm test         # combat rules
npm run build    # type-check and bundle
```

Press Esc (or P) to pause; the menu lists every control and sets the opponent. Keys 1, 2 and 3 also pick dummy, sparring or full fight.

## On a phone

Run `npm run dev:phone` and open the "Network" address it prints on a phone on the same Wi-Fi. While it runs, anyone on that network can open the game. Hold the phone sideways. The touch controls appear by themselves, and the pause menu lists them.

## Movement

| Move | How |
| --- | --- |
| Jump | Space, hold for height |
| Fly | Space again in the air, then Space / C to climb and sink. X to drop. |
| Aim flight | W heads for the locked target, or where a free camera looks |
| Dash | Shift plus a direction, chainable, on the ground or in the air |
| Sprint / boost | Hold Shift out of a dash |
| Leap | Space during a dash or sprint |
| Meteor dive | Double-tap C in the air |

`/sounds.html` in the dev server plays each sound on its own. Every sound is built in `src/helpers/foley.ts`; volumes are in `src/audio/sfx.ts`.

`/poses.html` in the dev server shows every pose side by side (`?set=live`, `move` or `fight`).

## Layout

| Path | What is there |
| --- | --- |
| `src/config/tuning.ts` | Every feel number: speeds, frame data, hitstop, counter windows |
| `src/sim/` | Combat rules at a fixed 60 Hz, no rendering |
| `src/anim/` | Poses, clips and the animator |
| `src/render/` | Camera, effects, fighter visuals |
| `src/helpers/` | Shared helper functions |

## Rounds

Best of three. The rules are in `src/sim/match.ts`: who may act, who won, and what happens next, with no rendering. Feed it both players' input each step and it gives the same fight every time.

## Counters

| Counter | How |
| --- | --- |
| Slip (parry) | Every heavy, even in the middle of a combo or after a chase, but not while your stance is broken or you are staggered. The attacker's eyes flash red as it winds up, always for the same time; tap guard just before it lands to flip round to their side. Hold A or D to pick the side. |
| Dodge | Dash away or sideways during the wind-up of any attack, heavies included. With no direction held, a dash near an incoming attack hops back. |
| Vanish | Dash just before a strike lands to reappear behind the attacker. |
| Counter-hit | Strike during the opponent's wind-up for more damage. |
| Clash | Both strikes land on the same frame. |

## Attacks

Left click (J) is light, a string of two punches and three kicks. Right click (K) is heavy and goes through guard. After two hits in a row a heavy becomes the finisher and knocks the opponent away. Further hits past five barely stun, so combos always end.

### Aimed toss and chase

Hold a direction as the finisher lands to aim it: W far, S or Space up, A or D sideways, C into the ground for a bounce. Then press Shift once to chase. On arrival, light is two quick kicks and heavy is a spike into the ground. An instant chase into light is certain; the spike is a heavy, so it can be slipped or escaped.

The one being tossed can get out after a third of a second: Shift to dash away, or F to stop and guard, which can slip the spike if timed. There is one toss per combo.

### Stance

The yellow bar. Movement never costs it.

| Action | You | Opponent |
| --- | --- | --- |
| Land a heavy / toss / spike | +12 / +15 / +20 | the same, lost |
| Slip a heavy | +20 | -15 |
| Block a light | -3 | |
| Vanish / escape a combo / link a chase | -15 / -30 / -10 | |

It refills slowly by itself. It breaks only when empty: about a second wide open, with no escape, then it returns to 40.

### Escapes and links

One Shift just before the next blow of a combo lands vanishes out of it. Mashing does not work.

After an air kick or a spike, Shift as the ring closes chases again. The window is 8 frames, then 6, 4 and 3, and damage falls each time. There is no fixed limit: a combo lasts until the attacker misses a window or runs out of stance, or the victim times an escape.
