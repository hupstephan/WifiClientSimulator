# WifiClientSimulator

A Wi-Fi simulator in the browser. Load a floor plan, place access points and let virtual people walk around while they call, meet, email or browse. You see live what that does to signal, roaming, response time and call quality.

**Status:** 0.18, a first working version. Meant for learning and comparing scenarios, not as a replacement for a site survey.

## Start

Open `index.html` in a browser. There is nothing to install or build. The tests need Node 20 or newer:

```
npm test
```

## Use

1. **Project**: upload a floor plan (PNG, JPG or PDF). Add more floors under **Building**.
2. **Scale** (gear above the map): click two points and enter the real distance. Required after every upload.
3. **Walls and area**: let WifiClientSimulator recognize the walls and check the attenuation. Select or draw the area that needs Wi-Fi, click it and enter the minimum signal, SNR, data rate, response time and packet loss.
4. **Clients**: choose number, devices, Wi-Fi version and movement. Use Auto-add, place a single client on the map, or several as a group in one room.
5. **APs**: choose an AP profile (Wi-Fi 4, 5, 6, 6E or 7) and set its radios, channels, PSC, 802.11r/k/v and other features. APs with that profile follow every change. Place them automatically or yourself.
6. **Overview**: see whether the areas meet their requirements, and the top 10 worst connections with causes.
7. **Timeline**: drag back in time to inspect dips.
8. **Advice**: read what went wrong, test a change and adopt it.
9. **Compare**: guard interval, OFDM and OFDMA, 4x4 and 8x8, an extra AP, 802.11r/k/v and more.

## Structure

| File | Contents |
|---|---|
| `src/engine.js` | Radio model, roaming, traffic and walking. No DOM, also usable in Node. |
| `src/plan.js` | Coverage, AP profiles, channel plan and automatic placement |
| `src/advice.js` | Observations and testable suggestions |
| `src/detect.js` | Recognizes walls, glass and doors in an image |
| `src/sample.js` | Sample office, generic AP models and defaults |
| `src/app.js` | Map, editing and panels |
| `test/engine.test.js` | Tests |
| `docs/MODEL.md` | Formulas, assumptions and limitations (in Dutch) |

Code comments, tests and the files in `docs/` are still in Dutch.

## Ideas

- Calibrate with your own measurements (CSV with position and RSSI)
- Antenna patterns instead of a single gain figure
- Recognize slanted walls
- Library with verified datasheet values
- OKC, PMK caching, MLO and DFS events

## Contributing

If you change the model, add a test and name the source of the number in `docs/MODEL.md`. Do not submit confidential floor plans as examples.

License: MIT.
