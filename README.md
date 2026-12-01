# METAR Display

A Stream Deck plugin that displays current aviation METAR weather information for an individual airport or reporting station.

## Summary of Latest Update

Version 2.2.0 adds native macOS clipboard support via `/usr/bin/pbcopy` alongside the existing Windows PowerShell clipboard path, allowing both short-press and long-press copy actions to work seamlessly on macOS and Windows while preserving all weather display formatting, refresh intervals, and alert states.

## Features

- **Customizable ICAO & Timings:** Configure a different ICAO station, adjust the long-press duration via a slider, and set custom auto-refresh intervals (in minutes) directly from the Stream Deck Property Inspector.
- **Cross-Platform Clipboard Support:** Short press copies the latest raw METAR to the clipboard, and long press forces a fresh METAR update, updates the display, and copies it to the clipboard on both Windows (`Set-Clipboard`) and macOS (`pbcopy`).
- **Wind & Environmental Display:** Wind direction, speed, gusts, standard visibility, significant weather, and cloud layers are clearly formatted across four lines.
- **Dynamic Visual Alert States:** Key backgrounds change dynamically based on wind and hazard conditions:
  - **Green:** 0–16 kt gust
  - **Yellow:** 17–23 kt gust
  - **Pulsing Red:** Winds or gusts at or above 24 kt, or any cloud/fog below 500 ft
  - **Pulsing Red & Blue:** No-go icing conditions or hard cold-weather limit ($< -20^\circ\text{C}$)
  - **Pulsing Yellow & Blue:** Moderate icing risk conditions

## Icing & Operational Alert Logic

The plugin evaluates current METAR observations (excluding `RMK` remarks for hazard triggers) across severity tiers:

1. **No-Go Icing / Cold Limit (Red & Blue Alternating Pulse):**
   - Temperature below $-20^\circ\text{C}$ ($-4^\circ\text{F}$)
   - Freezing or frozen precipitation/obscuration codes (`FZRA`, `FZDZ`, `FZFG`, `PL`, `GS`, `GR`, `IC`, `SG`, `UP`)
   - Moderate or heavy snow (`SN`, `+SN`), or any `SN` above $-2^\circ\text{C}$ ($28^\circ\text{F}$)
   - Visible moisture (`RA`, `DZ`, `FG`, `BR`, including `VC`) or ceiling/vertical visibility (`BKN`, `OVC`, `VV` $\le 005$) when temperature is $\le +2^\circ\text{C}$ ($36^\circ\text{F}$)

2. **Moderate Icing Risk (Yellow & Blue Alternating Pulse):**
   - Light dry snow (`-SN` / `-SHSN`) at $-2^\circ\text{C}$ ($28^\circ\text{F}$) or colder
   - Visible moisture (`RA`, `DZ`, `FG`, `BR`, including `VC`) or ceiling/vertical visibility $\le 005$ when temperature is between $+3^\circ\text{C}$ and $+5^\circ\text{C}$ ($37\text{–}41^\circ\text{F}$)
   - Near-saturation air ($\text{spread} \le 3^\circ\text{C}$ / $5^\circ\text{F}$) with no precipitation/moisture when temperature is $\le +2^\circ\text{C}$ ($36^\circ\text{F}$)

3. **Wind / Gust & Low Ceiling/Fog Alert (Pulsing Red):**
   - Sustained wind or gusts $\ge 24\text{ kt}$
   - Any cloud layer (`FEW`, `SCT`, `BKN`, `OVC`, `VV`) below $500\text{ ft}$ ($< 005$) or fog (`FG`, `FZFG`) not already escalated to an icing pulse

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
3. Adjust the **Long Press (ms)** slider to your preferred hold duration.
4. Set the **Refresh (min)** interval to your desired auto-update frequency.

### Example

Enter:

```text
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

The key uses four lines:

```text
KAVP
330° 20G27
3/4SM
+TSRA
```

The fourth line prioritizes significant weather. If no significant weather is present, it displays `CLR` when applicable or the lowest reported cloud layer.

For calm winds:

```text
KAVP
CALM
10SM
CLR
```

## Changelog

### v2.2.0

- Added native macOS clipboard support using `/usr/bin/pbcopy` via `process.platform === "darwin"` while preserving Windows `Set-Clipboard` support (`win32`).
- Kept short-press and long-press copy behavior, confirmation checkmarks, display formatting, and alert logic consistent across platforms.

### v2.1.0

- Updated wind/gust red pulse threshold from $> 28\text{ kt}$ to $\ge 24\text{ kt}$ and removed the separate static 24–28 kt red state.
- Added alternating yellow/blue pulse (`moderate_icing_pulse`) for moderate icing conditions (`-SN` at $\le -2^\circ\text{C}$, moisture/low ceiling at $+3^\circ\text{C}$ to $+5^\circ\text{C}$, and near-saturation spread $\le 3^\circ\text{C}$ at $\le +2^\circ\text{C}$).
- Refined no-go red/blue pulse (`icing_pulse`) criteria to cover temperatures below $-20^\circ\text{C}$, freezing/frozen precipitation codes, snow severity/temperature cutoffs, and visible moisture/ceilings $\le 005$ at $\le +2^\circ\text{C}$.

### v2.0.0

- Added Property Inspector controls for customizable long-press duration (`longPressMs` slider) and METAR refresh interval (`refreshMinutes` text input).
- Introduced alternating red/blue icing alert pulsing and flashing red low-ceiling/fog and high-gust alerts.
- Improved wind parsing (`\d{1,3}`, `VRB`, `CALM`), negative temperature parsing (`M` prefix), safe cloud layer mapping, and remarks (`RMK`) isolation.

## Data Source

METAR data is retrieved from the U.S. Federal Aviation Administration Aviation Weather Center API.

## Requirements

- Windows 10 or later or macOS with Stream Deck software
- Stream Deck software 7.1 or later
- Stream Deck hardware
- Internet connection for METAR updates

## Notes

The plugin displays aviation weather information based on the latest METAR retrieved from the data source. It should not be considered a substitute for official aviation weather products, NOTAMs, forecasts, or other required preflight information.

## Version

**2.2.0**

## Author

**Mayan Hawk**