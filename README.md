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

Run `npm run dev:phone` and open the "Network" address it prints on a phone on the same Wi-Fi. While it runs, anyone on that network can open the game. It plays upright or sideways. The touch controls appear by themselves, and the pause menu lists them.

## Play a friend

"Play a friend" in the pause menu gives you a link to share. It is yours for good: the room is only a code in the link, so there is nothing on a server to expire. Whenever both of you have it open, the fight starts by itself, and a reload brings you back to it.

The two browsers talk to each other directly, through [Trystero](https://github.com/dmotz/trystero). Public relays pass on the first introduction, encrypted. Some strict networks block direct connections; switching between Wi-Fi and mobile data usually helps. Whoever made the link runs the match, and the other side plays ahead and is corrected smoothly.

## Touch controls

| Touch | What it does |
| --- | --- |
| Left thumb | Move |
| Light, Heavy, Guard | Tap, or hold Guard |
| Jump | Hold for height. Again in the air to fly, then hold to climb |
| Jump, swipe down | Sink; a quick flick dives |
| Dash | Goes where the stick points, or at the opponent. Hold to sprint or boost |
| Heavy, swipe down | Aims a toss into the ground |
| Slide from Dash onto Light or Heavy | Rush attack, from the side the stick points |

A button glows when it is the moment to press it: Heavy to toss, Dash to chase.

The tutorial has five short lessons on a dummy. Each explains itself and waits for "Start", shows the whole sequence, and stops time until the right button is pressed. "Chases and combos" jumps to the combo part, and "Advanced moves" holds the rest. They are under "Learn" in the pause menu, and offered on a first visit.

## Movement

| Move | How |
| --- | --- |
| Jump | Space, hold for height |
| Fly | Space again in the air, then Space / C to climb and sink. X to drop. |
| Aim flight | W heads for the locked target, or where a free camera looks |
| Dash | Shift plus a direction, chainable, on the ground or in the air. Hold another direction to bend it |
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

### Grab

G, or light while holding guard (Grab on touch). It beats a guard and cannot be slipped. A dash gets away, a jab beats it to the punch, and a miss leaves you open. It cannot catch someone already in a combo. A catch plays one of three finishers (Sky Driver, Cyclone, Meteor Barrage), all for the same damage. Their scripts are in `src/helpers/grab.ts`.

### Rush attacks

Attack during a dash, boost or dive to curve in on the opponent from up to 14 m away. The held direction picks the line: W straight in, A or D round to a flank, Space from above, C from below (when they are in the air). It works in the middle of a string too, so a dash can carry the next hit round to another side.

- A guard that is already up turns slowly, so a flanking light gets round it. Raise it late and it faces the blow.
- Shift early in a light rush breaks off into another dash, as a feint.
- A heavy rush has the same red warning and the same slip timing as any other heavy.
- Two rushes that meet head on clash and throw both fighters back.
- A dash still gets away, and a quick jab beats a rush to the punch.

The curve is in `src/helpers/approach.ts`, its numbers under `RUSH` in `src/config/tuning.ts`.

### The city

The fight starts in a plaza in the middle of a small town: two streets each way, a handful of buildings, a park with a shallow lake, and a barrier round the edge. Roofs can be stood on. A body thrown into a wall or the barrier hard enough takes a little extra damage and bounces back, so the thrower can follow up. Each hit also wears the building down: it darkens, leans, and finally collapses, and a throw with enough speed goes straight through. Buildings are rebuilt each round. The layout is `CITY`, `STREETS` and `LAKE` in `src/config/tuning.ts`; trees and lamps are decoration only.

### Stale endings

Finishers (by direction), the full light string, the spike, the air kick and the grab each do less when repeated within the last three endings: 70%, then 50%, of their damage and stance. The screen says STALE when it happens.

### Aimed toss and chase

Hold a direction as the finisher lands: W or stick up sends them up, S or stick down into the ground for a knockdown, A and D or left and right sideways. With nothing held they fly straight ahead. Space also means up, and C (or a swipe down on Heavy) down. Then press Shift once to chase. On arrival, light is two quick kicks and heavy is a spike into the ground. An instant chase into light is certain; the spike is a heavy, so it can be slipped or escaped.

The one being tossed can get out after a third of a second: Shift to dash away, or F to stop and guard, which can slip the spike if timed. There is one toss per combo.

### Other ways to finish

- **Knockdown:** aim the finisher down. It does a little more damage, but there is no chase. They cannot be hit or escape until they stand, so meet them as they get up.
- **Full light string:** land all five lights in a row to knock them down and take 15 extra stance.
- **Juggle:** chase an upward toss and light gives up to four air hits instead of two.

### Stance

The yellow bar. Movement never costs it.

| Action | You | Opponent |
| --- | --- | --- |
| Land a heavy / toss / spike | +12 / +15 / +20 | the same, lost |
| Slip a heavy | +20 | -15 |
| Block a light | -3 | |
| Vanish / escape a combo / counter a chase | -15 / -30 / -20 | |
| Chasing again in one combo | -10, then -20, -30, -40 | |

It refills slowly by itself. It breaks only when empty: about a second wide open, with no escape, then it returns to 40.

### Escapes and links

One Shift just before the next blow of a combo lands vanishes out of it. Mashing does not work.

After an air kick or a spike, Shift chases again: any time in the next three quarters of a second, no timing needed. Each further chase costs more stance and does less damage.

The answer is the counter-dash. While the other fighter is flying in to catch you, one Shift slips you behind them and leaves them open. Mashing does not work, so a chaser can wait to draw out an early press.
