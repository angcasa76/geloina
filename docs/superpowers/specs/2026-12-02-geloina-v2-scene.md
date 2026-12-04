# Geloina v2: animated pixel-art scene (design)

Status: decided by Gel in chat, 2026-12-02

- Art style: pixel art (chunky low-res canvas scaled up with crisp pixels, CRT-style scanlines). The art is original and is not copied from Krillion's assets.
- One continuous scene. The start screen is the Western Richmond Gates in side view, with an animated sky, drifting clouds and the logo. Pressing Daily or Unlimited drives the car through the gates, and the same scene becomes the play screen.
- Movement adds up across the dive. The car drives right; each answer moves it that tier's meters (1 m = 0.5 px of world), so the odometer climbs from 0 to 7,000 m. At the end of each drive, that tier's building (Taylor, Weldon, ACEB, UCC, Middlesex, Alumni Hall) stands where the car pulls up. A miss honks and puffs with no movement.
- Day to night: sky colour, sun and moon are keyed to the odometer (morning at 0 m, golden hour around 4,500 m, sunset around 5,800 m, night at 7,000 m). Windows and lamps light up at night.
- Sound effects are synthesized with WebAudio, so there are no audio files: engine hum while driving, a honk on a miss, a chime on One in a Gelo, a blip on every reveal, and ticks in the last 5 seconds. There's a mute toggle that is remembered.
- Ambient life: pixel students walk the sidewalk, squirrels hop on the grass, and geese waddle along.
- The tier legend is removed from home and lives behind the "?" button in the top bar, along with How to Play. The top bar also has sound and leaderboard buttons.
- The game logic, prompt bank, leaderboard and end screen are unchanged. The element ids used by the smoke test are kept.
- Reduced motion: the drive jumps to the end and clouds and critters stay still.
