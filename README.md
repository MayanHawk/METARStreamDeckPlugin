# METAR Display

A Stream Deck plugin that displays current aviation METAR weather information for an individual airport or reporting station.

## Summary of Latest Update

This release refines the plugin's weather evaluation and visual alert logic to align with updated operational flight limits and icing thresholds. Rather than treating all winter moisture or ceiling alerts identically, the plugin now separates severe no-go icing and hard cold-weather limits from moderate icing conditions, while bringing wind/gust alerts in line with the 24 kt threshold.

## Features

- **Customizable ICAO & Timings:** Configure a different ICAO station, adjust the long-press duration via a slider, and set custom auto-refresh intervals (in minutes) directly from the Stream Deck Property Inspector.
- **Short & Long Press Actions:**
  - Short press copies the latest raw METAR to the Windows clipboard.
  - Long press forces a fresh METAR update, updates the display, and copies it to the clipboard.
- **Wind & Environmental Display:** Wind direction, speed, gusts, standard visibility, significant weather, and cloud layers are clearly formatted across four lines.
- **Dynamic Visual Alert States:** Key backgrounds change dynamically based on wind and hazard conditions:
  - **Green:** 0–16 kt gust
  - **Yellow:** 17–23 kt gust
  - **Pulsing Red:** Winds or gusts at or above 24 kt, or any cloud/fog below 500 ft
  - **Pulsing Red & Blue:** No-go icing conditions or hard cold-weather limit ($\lt -20^\circ\text{C}$)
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

## Changelog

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

- Windows 10 or later
- Stream Deck software 7.1 or later
- Stream Deck hardware
- Internet connection for METAR updates

## Notes

The plugin displays aviation weather information based on the latest METAR retrieved from the data source. It should not be considered a substitute for official aviation weather products, NOTAMs, forecasts, or other required preflight information.

## Version

**2.1.0**

## Author

**Mayan Hawk**