# Pashupati 3D Explorer — Audio Assets Directory

By default, **Pashupati 3D Explorer** generates all spatial river, temple bell, courtyard air, rain, wind, thunder, wildlife, and surface-footstep `AudioBuffer` assets procedurally in memory via the Web Audio API (`src/audio/AudioManager.ts`), so the application runs completely offline with zero missing network requests.

## Optional External Audio Files (CC0 / Public Domain)

If you want to layer or replace procedural buffers with field recordings (recommended sources: FreeSound CC0 / Wikimedia Commons public-domain Himalayan & temple ambience recordings), place normalized mono or stereo `.ogg` / `.wav` files here using the following filenames and pass their URLs to `AudioManager.loadBuffer(key, url, fallbackSynth)`:

- `bagmati_river_loop.ogg` — Continuous mountain river flow (mono loopable, 44.1/48 kHz)
- `river_ghat_splash_loop.ogg` — Shallow stone-step water lapping loop
- `temple_bell_bronze.ogg` — Cast bronze Nepalese temple bell strike (mono one-shot)
- `courtyard_ambience_loop.ogg` — Open stone courtyard outdoor air & soft temple resonance
- `rain_stone_loop.ogg` — Steady rainfall on flagstone and courtyard paving
- `rain_roof_loop.ogg` — Rain pattering on copper pagoda roofs
- `valley_wind_loop.ogg` — Valley breeze & canopy wind gust bed
- `thunder_roll.ogg` — Distant Kathmandu valley thunder roll
- `mrigasthali_birds.ogg` — Himalayan bulbul / sparrow morning & dusk calls
- `night_crickets.ogg` — Evening & nocturnal cricket chorus
- `footstep_stone.ogg` — Single dry flagstone step one-shot
- `footstep_stairs.ogg` — Single carved stone stair step one-shot
- `footstep_grass.ogg` — Single grass/lawn step one-shot
- `footstep_wood.ogg` — Single timber bridge/threshold step one-shot
- `footstep_earth.ogg` — Single dirt forest path step one-shot
