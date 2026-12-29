# WifiClientSimulator

> [!WARNING]
> **This is a test version.** It is still being improved, so you may run into mistakes and things can change. I hope to release the final version around the end of January 2027.

**See how your Wi-Fi feels to the people using it, before you hang a single access point.**

### [▶ Open the simulator](https://hupstephan.github.io/WifiClientSimulator/)

Free, nothing to install, no account needed.

[![WifiClientSimulator with a heat map, access points and moving clients](docs/screenshot.png)](https://hupstephan.github.io/WifiClientSimulator/)

Most Wi-Fi planning tools show you coverage. WifiClientSimulator also shows what happens to the clients: people walk through your floor plan while they call, meet, email or browse, and you see live how they roam, how long that takes and where the connection dips.

## What you can do

- **Start with a template**: a home, a two-floor office building or a school, with walls, doors, access points and clients
- **Load your own floor plan** (PNG, JPG or PDF), with several floors; tilted scans are straightened and the walls are recognized for you
- **Place access points** yourself or automatically, with profiles for Wi-Fi 4, 5, 6, 6E and 7
- **Choose your country**: channels, power and DFS rules for 181 country codes, from the Linux wireless-regdb
- **See what each setting does**: PSC and non-PSC channels, RNR, FILS, WPA3, PMF, 802.11r/k/v, DFS radar, and for Wi-Fi 7 MLO, puncturing and 4096-QAM. Every setting explains what happens when it is on and off
- **Add clients** such as laptops, tablets and smartphones that walk around or stay put
- **Watch roaming live**, with or without 802.11r, k and v
- **Record a pcap of one client**: watch beacons, probes, RNR, association, 802.1X, the 4-way handshake and 802.11r live, filter with one click, read the analysis of every roam and open the file in Wireshark
- **View heat maps** for signal, SNR, data rate, throughput, channel use, airtime and channel overlap
- **Go back in time** to see who had a bad moment, where and why
- **Get advice**, test a change and compare the results

## Good to know

- **Your floor plans stay with you.** Everything runs in your browser and your project is not uploaded anywhere. Fonts and the PDF reader are loaded from public servers.
- **It is a simulation.** Attenuation, roaming times and some other values are assumptions and have not been calibrated with measurements. Use it to learn and to compare designs, not to replace a site survey.
- **Feedback is welcome.** Found a problem or have an idea? [Open an issue](https://github.com/hupstephan/WifiClientSimulator/issues).

## Support this project

WifiClientSimulator is free. If it helps you, you can [☕ buy me a coffee on Ko-fi](https://ko-fi.com/stephanhup). It helps me to keep improving it and sharing what I know.

## How to use it

In a hurry? Choose **Templates** at the top right and pick a home, an office building or a school, then press play.

1. **Project**: upload a floor plan (PNG, JPG or PDF). Add more floors under **Building**.
2. **Scale** (gear above the map): click two points and enter the real distance. Required after every upload.
3. **Walls and area**: let WifiClientSimulator recognize the walls and check the attenuation. Select or draw the area that needs Wi-Fi, click it and enter the minimum signal, SNR, data rate, response time and packet loss.
4. **Clients**: choose number, devices, Wi-Fi version and movement. Use Auto-add, place a single client on the map, or several as a group in one room.
5. **APs**: choose an AP profile (Wi-Fi 4, 5, 6, 6E or 7) and set its radios, channels, PSC, 802.11r/k/v and other features. APs with that profile follow every change. Place them automatically or yourself.
6. **Overview**: see whether the areas meet their requirements, and the top 10 worst connections with causes.
7. **Timeline**: drag back in time to inspect dips.
8. **Advice**: read what went wrong, test a change and adopt it.
9. **Compare**: guard interval, OFDM and OFDMA, 4x4 and 8x8, an extra AP, 802.11r/k/v and more.

## Run it yourself

Download this repository and open `index.html` in a browser. There is nothing to build. The tests need Node 20 or newer:

```
npm test
```

## Structure

| File | Contents |
|---|---|
| `src/engine.js` | Radio model, roaming, traffic and walking. No DOM, also usable in Node. |
| `src/pcap.js`, `src/pcapui.js` | Capture of one client as real 802.11 frames, and its window |
| `src/plan.js` | Coverage, AP profiles, channel plan and automatic placement |
| `src/advice.js` | Observations and testable suggestions |
| `src/detect.js` | Recognizes walls, glass and doors in an image |
| `src/i18n.js` | Language choice: English, Spanish, Dutch, German and French |
| `src/lang.js` | All translations; add or correct a line here |
| `src/sample.js` | Sample office, generic AP models and defaults |
| `src/templates.js` | The home, office building and school templates |
| `src/app.js` | Map, editing and panels |
| `test/engine.test.js` | Tests |
| `docs/MODEL.md` | Formulas, assumptions and limitations (in Dutch) |

Code comments, tests and the files in `docs/` are still in Dutch.

## Ideas

- Calibrate with your own measurements (CSV with position and RSSI)
- Antenna patterns instead of a single gain figure
- Recognize slanted walls
- Library with verified datasheet values
- Restricted TWT, SCS, AFC (standard power on 6 GHz) and MLO over three bands at once

## Contributing

If you change the model, add a test and name the source of the number in `docs/MODEL.md`. Do not submit confidential floor plans as examples.

## License

[MIT](LICENSE): free to use, change and share.
