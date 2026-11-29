# Keys Please

A phone-first browser valet game: draw paths, find the right car from a customer's description, and park smart to keep a growing mall moving.

**Status:** experiment 1, a gray-box sandbox for testing whether directing valets and cars with a finger feels good. There's no economy, no progression and no art yet.

Play: https://haydenmay.github.io/keys-please/ (deployed automatically from `main`)

## How to play the sandbox

- **Career (default):** you start with 8 stalls, 2 curb spots and 1 valet. Rows are drawn full length from the start, with unopened stalls coned off; Expand the lot opens 4 more at a time (up to 32) by making rows longer, not adding rows, so cars stay big on a phone. Traffic in the lot is one-way (in through the near lane, along the aisle, out the far lane, marked with arrows). The street along the mall is two-way, and the curb spots sit together in front of the desk. A shift ends once every customer has arrived and left. Your earnings go into the bank, and you spend them in a shop with fixed upgrades: hire a valet, expand the lot, widen the curb, running shoes, Key board (roof colors on parked cars) and Express curb spot (turns one curb spot into pickups-only). Each shift brings more customers, arriving faster. Cars start plain ("Red sedan"), and identifying extras unlock over the shifts: racing stripes and white or black roofs in shift 3, roof racks and roof boxes in shift 6, spoilers in shift 10 (tunable via `career.extraUnlocks`). Once the last customer is parked it's closing time, and everyone still inside leaves within 3–10s. Whenever nothing needs you, the game fast-forwards at 4×. Progress saves on the device; use Tune → New career to start over. Set `career.enabled` off for the old endless sandbox.

- **Drop-off:** a car with a yellow diamond is waiting at the curb. Its label shows the reason for the visit and an estimated stay (Gym ~10–20s, Diner ~20–40s, Steakhouse ~55–85s, Movie ~70–100s; all tunable under `stores`). Quick visits belong near the curb and long ones deep in the lot. In career mode, parked cars only show a store-colored roof dot after you buy the **Key board** upgrade. Until then, remembering who's who is up to you.
- **Earnings** = tip + parking fee ($4 per minute parked). Tips shrink the longer a pickup waits and are scaled by store, so steakhouse customers tip best.
- **Pickup:** a ticket appears in the Pickups panel. Find that car and send it to the curb. If you pick the wrong car, the keys don't fit.
- **Queue mode (default):** tap a car, then tap where it should go. That adds a numbered order to one shared list, and the nearest free valet takes the next order. A car being worked on shows an arrow badge in that valet's color. Tap a queued car to cancel its order. After a job, valets wait a couple of seconds, then walk back to the desk if nothing's queued.
- **Curb:** any curb spot works for a pickup, even a busy one. If every spot is taken, the valet pulls into the curb lane and waits. After a few seconds, the customer walks out to the car there instead. New arrivals can't take a curb spot that an incoming pickup needs, so they wait on the street, and they give up after 30s.
- **Other valet modes** (top button): **Tap** sends the nearest valet but you drag the car yourself; **Draw** means you drag everything.
- **Tune** opens a panel with every number and color. Settings marked ↻ need a restart. **Save tuning** keeps your settings on that device.
- **Sound:** synthesized effects (no audio files): key jingle, tip cha-ching, desk bell for pickups, impatient honk, wrong-key buzz, closing and end-of-shift chimes. 🔊 toggles mute (remembered). The volume of every sound is in Tune → audio. On iPhone, the ringer switch mutes web sounds unless `audio.ignoreSilentSwitch` is on.
- **Icons:** custom PNGs in `public/icons/`, sliced from the sheets in `art/source/` by `tools/slice-icons.py` (magenta background is keyed out). File names are in config `icons`, so you can swap art without touching code; with icons off, the UI falls back to text.
- `?seed=123` in the URL replays a specific shift. Space pauses.

## What we're testing

| Experiment | Question | Status |
| --- | --- | --- |
| 1. Controls | Does directing valets and cars feel good? Queue vs. tap vs. draw? | **In this build** |
| 2. Prediction | Do ticket reasons (gym vs. steakhouse) make parking choices interesting? | **In this build** |
| 3. Aisle stacking | Does blocking and unblocking cars create good decisions? | Later |
| 4. Rush | Does it all combine into fun pressure? | Later |

## Dev

```bash
npm install
npm run dev        # local server (use --host to open on your phone on the same Wi-Fi)
npm run sim        # headless bot shifts: random vs. smart parking, catches stuck cars
npm run sim -- 20 300 4 2 # stress: 20 shifts, 300s each, an arrival every 4s, only 2 curb spots
npm run career-sim -- 10  # bot plays a 10-shift career, buying the cheapest upgrades
npm run pacing -- 6 8     # before/after pacing comparison on the same seeds
npm run stress            # deadlock stress matrix (648 shifts) + scripted curb jam
npm run build
```

## Iteration notes

- [Pacing iteration 1](docs/iteration-pacing-1.md): shorter shifts, deadlock verification, ticket overflow, economy retune, and before/after numbers

## Code layout

- `src/config.ts`: every tunable value and color
- `src/sim/`: the headless simulation (lot graph, routing, cars, valets, tickets). It has no three.js imports, so it can be tested without rendering.
- `src/render/`: the three.js top-down view, which only reads the sim
- `src/input.ts`: one-finger tap and draw gestures
- `src/ui.ts`: HUD, pickup tickets, toasts
- `tools/headless-sim.ts`: the bot player used by `npm run sim` and CI
