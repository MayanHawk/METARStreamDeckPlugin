# METAR Display

A Stream Deck plugin that displays current aviation METAR weather information for an individual airport or reporting station.

## Summary of Latest Update

Version 3.0.0 introduces user-configurable tile customization, including switching wind speed between knots (`KT`) and miles per hour (`MPH` rounded up, while keeping tile colors driven by reported `KT`), displaying wind direction as degrees (`###°`) or 8-point cardinal sectors (`45°` increments), showing a dedicated temperature line (`°C` or `°F`), reordering or toggling individual tile lines, and resetting settings to defaults from the Property Inspector.

## Features

* **Customizable ICAO, Timings & Tile Layout:** Configure the ICAO station, adjust long-press duration and auto-refresh interval, reorder tile lines, toggle individual lines on/off, and reset settings to defaults in the Property Inspector.

* **Flexible Wind & Temperature Display:** Choose between `KT` and `MPH` (rounded up to the nearest whole integer), switch between degree (`###°`) and 8-point cardinal (`45°` sectors) wind directions, and optionally display temperature on its own line in `°C` or `°F`.

* **Cross-Platform Clipboard Support:** Short press copies the latest raw METAR to the clipboard, and long press forces a fresh METAR update, updates the display, and copies it to the clipboard on both Windows (`Set-Clipboard`) and macOS (`pbcopy`).

* **Dynamic Visual Alert States:** Key backgrounds change dynamically based on wind and hazard conditions while always using reported knot values for color and alert evaluation:

  * **Green:** 0–16 kt gust

  * **Yellow:** 17–23 kt gust

  * **Pulsing Red:** Winds or gusts at or above 24 kt, or any cloud/fog below 500 ft

  * **Pulsing Red & Blue:** No-go icing conditions or hard cold-weather limit ($< -20^\circ\text{C}$)

  * **Pulsing Yellow & Blue:** Moderate icing risk conditions

## Icing & Operational Alert Logic

The plugin evaluates current METAR observations (excluding `RMK` remarks for hazard triggers) across severity tiers:

1. **No-Go Icing / Cold Limit (Red & Blue Alternating Pulse):**

   * Temperature below $-20^\circ\text{C}$ ($-4^\circ\text{F}$)

   * Freezing or frozen precipitation/obscuration codes (`FZRA`, `FZDZ`, `FZFG`, `PL`, `GS`, `GR`, `IC`, `SG`, `UP`)

   * Moderate or heavy snow (`SN`, `+SN`), or any `SN` above $-2^\circ\text{C}$ ($28^\circ\text{F}$)

   * Visible moisture (`RA`, `DZ`, `FG`, `BR`, including `VC`) or ceiling/vertical visibility (`BKN`, `OVC`, `VV` $\le 005$) when temperature is $\le +2^\circ\text{C}$ ($36^\circ\text{F}$)

2. **Moderate Icing Risk (Yellow & Blue Alternating Pulse):**

   * Light dry snow (`-SN` / `-SHSN`) at $-2^\circ\text{C}$ ($28^\circ\text{F}$) or colder

   * Visible moisture (`RA`, `DZ`, `FG`, `BR`, including `VC`) or ceiling/vertical visibility $\le 005$ when temperature is between $+3^\circ\text{C}$ and $+5^\circ\text{C}$ ($37\text{–}41^\circ\text{F}$)

   * Near-saturation air ($\text{spread} \le 3^\circ\text{C}$ / $5^\circ\text{F}$) with no precipitation/moisture when temperature is $\le +2^\circ\text{C}$ ($36^\circ\text{F}$)

3. **Wind / Gust & Low Ceiling/Fog Alert (Pulsing Red):**

   * Sustained wind or gusts $\ge 24\text{ kt}$

   * Any cloud layer (`FEW`, `SCT`, `BKN`, `OVC`, `VV`) below $500\text{ ft}$ ($< 005$) or fog (`FG`, `FZFG`) not already escalated to an icing pulse

## Installation

1. Install the Stream Deck software.

2. Download `com.kbowery.metar.streamDeckPlugin`

3. Double-click `com.kbowery.metar.streamDeckPlugin`.

4. Stream Deck will install the plugin.

5. Open the Stream Deck application.

6. Find **METAR Display** in the action list.

7. Drag **METAR Display** onto a Stream Deck key.

## Configuring an Airport & Settings

After adding the action to a key:

1. Select the key in Stream Deck.

2. Enter the four-character ICAO station code in the **ICAO Station** field.

3. Adjust the **Long Press (ms)** slider and **Refresh (min)** interval as desired.

4. Choose your **Wind Speed Unit** (`KT` or `MPH`), **Wind Direction** (`###°` or 8-point cardinal `45°` sectors), and **Temp Unit** (`°C` or `°F`).

5. Toggle individual tile lines on/off, reorder lines as desired, or click **Reset to Defaults** to restore default values.

### Example

Enter:

```
KAVP
```

The key will display information from Wilkes-Barre/Scranton International Airport, updating according to your configured schedule.

## Using the Key

### Short Press

A short press copies the most recently retrieved raw METAR to the clipboard.

### Long Press

Hold the key for the configured long-press duration (default 1100 ms).

The plugin will:

1. Show the refresh indicator.

2. Retrieve a fresh METAR.

3. Update the key display.

4. Copy the newly retrieved raw METAR to the clipboard.

## Display Format

By default, the key uses four lines (`ICAO`, `Wind`, `Vis`, `Conditions / Clouds`), with an optional fifth `Temperature` line that can be enabled and reordered:

```
KAVP
330° 20G27
3/4SM
+TSRA
```

The conditions line prioritizes significant weather. If no significant weather is present, it displays `CLR` when applicable or the lowest reported cloud layer.

For calm winds:

```
KAVP
CALM
10SM
CLR
```

## Changelog

### v3.0.0

* Added wind speed unit selection (`KT` default vs. `MPH` rounded up to the nearest integer) while keeping tile colors and alert thresholds tied to reported `KT` values.

* Added wind direction formatting options between degrees (`###°` default, without leading zeros) and 8-point cardinal directions (`45°` sectors), preserving `CALM` and `VRB`.

* Added a configurable temperature line (`°C` default or `°F`, rounded to the nearest integer) along with per-line enable/disable toggles, custom line ordering, and a **Reset to Defaults** button in the Property Inspector.

### v2.2.0

* Added native macOS clipboard support using `/usr/bin/pbcopy` via `process.platform === "darwin"` while preserving Windows `Set-Clipboard` support (`win32`).

* Kept short-press and long-press copy behavior, confirmation checkmarks, display formatting, and alert logic consistent across platforms.

## Data Source

METAR data is retrieved from the U.S. Federal Aviation Administration Aviation Weather Center API.

## Requirements

* Windows 10 or later or macOS with Stream Deck software

* Stream Deck software 7.1 or later

* Stream Deck hardware

* Internet connection for METAR updates

## Notes

The plugin displays aviation weather information based on the latest METAR retrieved from the data source. It should not be considered a substitute for official aviation weather products, NOTAMs, forecasts, or other required preflight information.

## Version

**3.0.0**

## Author

**Mayan Hawk**