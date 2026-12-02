// after making changes, run these commands in C:\StreamDeckPlugins\metar
// npm.cmd run build
// streamdeck.cmd pack -f .\com.kbowery.metar.sdPlugin

import {
    action,
    KeyDownEvent,
    KeyUpEvent,
    SingletonAction,
    WillAppearEvent,
    WillDisappearEvent,
    DidReceiveSettingsEvent,
    SendToPluginEvent
} from "@elgato/streamdeck";

type SerializableJson =
    | string
    | number
    | boolean
    | null
    | SerializableJson[]
    | { [key: string]: SerializableJson };

type TileLineKey = "icao" | "wind" | "vis" | "conditions" | "temp";
type WindUnit = "KT" | "MPH";
type WindDirFormat = "DEG" | "CARDINAL";
type TempUnit = "C" | "F";

type MetarSettings = {
    icao?: string;
    longPressMs?: number | string;
    refreshMinutes?: number | string;
    windUnit?: WindUnit;
    windDirFormat?: WindDirFormat;
    showTemp?: boolean;
    tempUnit?: TempUnit;
    lineOrder?: TileLineKey[];
    enabledLines?: Partial<Record<TileLineKey, boolean>>;
    [key: string]: SerializableJson | undefined;
};

type MetarData = {
    rawOb?: string;
    temp?: number;
    dewp?: number;
    wdir?: number | string;
    wspd?: number;
    wgst?: number;
    visib?: string | number;
    clouds?: Array<{
        cover?: string;
        base?: number;
    }>;
};

type AlertMode = "none" | "red_pulse" | "moderate_icing_pulse" | "icing_pulse";

const DEFAULT_LINE_ORDER: TileLineKey[] = ["icao", "wind", "vis", "conditions", "temp"];

const DEFAULT_ENABLED_LINES: Record<TileLineKey, boolean> = {
    icao: true,
    wind: true,
    vis: true,
    conditions: true,
    temp: true
};

const DEFAULT_SETTINGS = {
    longPressMs: 1100,
    refreshMinutes: 5,
    windUnit: "KT" as WindUnit,
    windDirFormat: "DEG" as WindDirFormat,
    showTemp: true,
    tempUnit: "C" as TempUnit,
    lineOrder: [...DEFAULT_LINE_ORDER],
    enabledLines: { ...DEFAULT_ENABLED_LINES }
};

const CARDINALS_8 = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;
const MPH_PER_KT = 1.15077945;

@action({ UUID: "com.kbowery.metar.display" })
export class MetarAction extends SingletonAction<MetarSettings> {

    // ============================================================
    // DEFAULT TIMING SETTINGS
    // ============================================================

    private readonly DEFAULT_LONG_PRESS_MS = DEFAULT_SETTINGS.longPressMs;
    private readonly REFRESH_INDICATOR_MS = 1500;
    private readonly DEFAULT_REFRESH_MINUTES = DEFAULT_SETTINGS.refreshMinutes;
    private readonly PULSE_INTERVAL_MS = 1100;

    // ============================================================
    // STATE
    // ============================================================

    private timers = new Map<string, ReturnType<typeof setInterval>>();
    private keyDownTimes = new Map<string, number>();
    private latestMetars = new Map<string, string>();
    private latestMetarData = new Map<string, MetarData>();
    private latestGusts = new Map<string, number>();
    private pulseTimers = new Map<string, ReturnType<typeof setInterval>>();

    // ============================================================
    // SETTINGS HELPERS
    // ============================================================

    private getLongPressMs(settings?: MetarSettings): number {
        const val = Number(settings?.longPressMs);
        return Number.isFinite(val) && val >= 200 ? val : this.DEFAULT_LONG_PRESS_MS;
    }

    private getRefreshIntervalMs(settings?: MetarSettings): number {
        const mins = Number(settings?.refreshMinutes);
        const validMins = Number.isFinite(mins) && mins >= 1 ? mins : this.DEFAULT_REFRESH_MINUTES;
        return validMins * 60 * 1000;
    }

    private getWindUnit(settings?: MetarSettings): WindUnit {
        return settings?.windUnit === "MPH" ? "MPH" : "KT";
    }

    private getWindDirFormat(settings?: MetarSettings): WindDirFormat {
        return settings?.windDirFormat === "CARDINAL" ? "CARDINAL" : "DEG";
    }

    private getTempUnit(settings?: MetarSettings): TempUnit {
        return settings?.tempUnit === "F" ? "F" : "C";
    }

    private getLineOrder(settings?: MetarSettings): TileLineKey[] {
        const raw = Array.isArray(settings?.lineOrder) ? settings.lineOrder : [];
        const validKeys = new Set<TileLineKey>(DEFAULT_LINE_ORDER);
        const seen = new Set<TileLineKey>();
        const ordered: TileLineKey[] = [];

        for (const item of raw) {
            if (validKeys.has(item) && !seen.has(item)) {
                seen.add(item);
                ordered.push(item);
            }
        }

        for (const fallback of DEFAULT_LINE_ORDER) {
            if (!seen.has(fallback)) {
                ordered.push(fallback);
            }
        }

        return ordered;
    }

    private isLineEnabled(settings: MetarSettings | undefined, key: TileLineKey): boolean {
        if (key === "temp" && typeof settings?.showTemp === "boolean") {
            return settings.showTemp;
        }
        const explicit = settings?.enabledLines?.[key];
        if (typeof explicit === "boolean") {
            return explicit;
        }
        return DEFAULT_ENABLED_LINES[key];
    }

    // ============================================================
    // STREAM DECK LIFECYCLE
    // ============================================================

    override async onWillAppear(ev: WillAppearEvent<MetarSettings>): Promise<void> {
        if (!ev.action.isKey()) return;

        const icao = this.normalizeIcao(ev.payload.settings.icao);
        if (!icao) {
            await ev.action.setTitle("SET\nICAO");
            return;
        }

        const intervalMs = this.getRefreshIntervalMs(ev.payload.settings);
        await this.refresh(ev.action.id, ev.action, icao, ev.payload.settings);
        this.startTimer(ev.action.id, ev.action, icao, intervalMs, ev.payload.settings);
    }

    override async onWillDisappear(ev: WillDisappearEvent<MetarSettings>): Promise<void> {
        this.stopTimer(ev.action.id);
        this.keyDownTimes.delete(ev.action.id);
        this.latestMetarData.delete(ev.action.id);
        this.stopPulse(ev.action.id);
    }

    override async onDidReceiveSettings(ev: DidReceiveSettingsEvent<MetarSettings>): Promise<void> {
        if (!ev.action.isKey()) return;

        const icao = this.normalizeIcao(ev.payload.settings.icao);
        this.stopTimer(ev.action.id);

        if (!icao) {
            this.latestMetars.delete(ev.action.id);
            this.latestMetarData.delete(ev.action.id);
            this.latestGusts.delete(ev.action.id);
            this.stopPulse(ev.action.id);
            await ev.action.setTitle("SET\nICAO");
            return;
        }

        const cachedData = this.latestMetarData.get(ev.action.id);
        if (cachedData) {
            await ev.action.setTitle(this.formatDisplay(cachedData, icao, ev.payload.settings));
        }

        const intervalMs = this.getRefreshIntervalMs(ev.payload.settings);
        if (!cachedData) {
            await ev.action.setTitle(`${icao}\nFETCH`);
        }
        await this.refresh(ev.action.id, ev.action, icao, ev.payload.settings);
        this.startTimer(ev.action.id, ev.action, icao, intervalMs, ev.payload.settings);
    }

    override async onSendToPlugin(ev: SendToPluginEvent<SerializableJson, MetarSettings>): Promise<void> {
        const payload = (ev.payload && typeof ev.payload === "object" && !Array.isArray(ev.payload))
            ? (ev.payload as { event?: SerializableJson })
            : undefined;
        if (payload?.event !== "resetToDefaults") return;

        const current = await ev.action.getSettings();
        const resetSettings: MetarSettings = {
            icao: current.icao,
            longPressMs: DEFAULT_SETTINGS.longPressMs,
            refreshMinutes: DEFAULT_SETTINGS.refreshMinutes,
            windUnit: DEFAULT_SETTINGS.windUnit,
            windDirFormat: DEFAULT_SETTINGS.windDirFormat,
            showTemp: DEFAULT_SETTINGS.showTemp,
            tempUnit: DEFAULT_SETTINGS.tempUnit,
            lineOrder: [...DEFAULT_SETTINGS.lineOrder],
            enabledLines: { ...DEFAULT_SETTINGS.enabledLines }
        };

        await ev.action.setSettings(resetSettings);

        const icao = this.normalizeIcao(resetSettings.icao);
        const cachedData = this.latestMetarData.get(ev.action.id);
        if (icao && cachedData && ev.action.isKey()) {
            await ev.action.setTitle(this.formatDisplay(cachedData, icao, resetSettings));
        }
    }

    // ============================================================
    // BUTTON PRESS HANDLING
    // ============================================================

    override async onKeyDown(ev: KeyDownEvent<MetarSettings>): Promise<void> {
        this.keyDownTimes.set(ev.action.id, Date.now());
    }

    override async onKeyUp(ev: KeyUpEvent<MetarSettings>): Promise<void> {
        const down = this.keyDownTimes.get(ev.action.id);
        this.keyDownTimes.delete(ev.action.id);

        if (!down) return;

        const elapsed = Date.now() - down;
        const icao = this.normalizeIcao(ev.payload.settings.icao);
        if (!icao) return;

        const longPressThreshold = this.getLongPressMs(ev.payload.settings);

        // LONG PRESS = FETCH FRESH METAR + COPY
        if (elapsed >= longPressThreshold) {
            await ev.action.setTitle(`${icao}\nREFRESH`);

            await this.updateKeyVisual(
                ev.action,
                this.latestGusts.get(ev.action.id),
                "none",
                true
            );

            await new Promise(resolve => setTimeout(resolve, this.REFRESH_INDICATOR_MS));

            await this.refresh(ev.action.id, ev.action, icao, ev.payload.settings);

            const metar = this.latestMetars.get(ev.action.id);
            if (metar) {
                await this.copyToClipboard(metar);
                await ev.action.showOk();
            }
            return;
        }

        // SHORT PRESS = COPY LAST METAR
        const metar = this.latestMetars.get(ev.action.id);
        if (metar) {
            await this.copyToClipboard(metar);
            await ev.action.showOk();
            return;
        }

        // NO METAR STORED YET = FETCH THEN COPY
        await this.refresh(ev.action.id, ev.action, icao, ev.payload.settings);
        const fresh = this.latestMetars.get(ev.action.id);
        if (fresh) {
            await this.copyToClipboard(fresh);
            await ev.action.showOk();
        }
    }

    // ============================================================
    // ICAO HANDLING
    // ============================================================

    private normalizeIcao(value?: string): string | undefined {
        const icao = value?.trim().toUpperCase();
        if (!icao || !/^[A-Z0-9]{4}$/.test(icao)) {
            return undefined;
        }
        return icao;
    }

    // ============================================================
    // AUTOMATIC REFRESH TIMER
    // ============================================================

    private startTimer(
        actionId: string,
        action: any,
        icao: string,
        intervalMs: number,
        settings?: MetarSettings
    ): void {
        this.stopTimer(actionId);

        const timer = setInterval(() => {
            void this.refresh(actionId, action, icao, settings);
        }, intervalMs);

        this.timers.set(actionId, timer);
    }

    private stopTimer(actionId: string): void {
        const timer = this.timers.get(actionId);
        if (timer) {
            clearInterval(timer);
            this.timers.delete(actionId);
        }
    }

    // ============================================================
    // METAR FETCHING & CONDITION EVALUATION
    // ============================================================

    private async refresh(
        actionId: string,
        action: any,
        icao: string,
        settings?: MetarSettings
    ): Promise<void> {
        try {
            const url = `https://aviationweather.gov/api/data/metar?ids=${icao}&format=json&taf=false&hours=24`;

            const response = await fetch(url, {
                headers: {
                    "User-Agent": "StreamDeck-METAR-Display/2.2.0"
                }
            });

            if (response.status === 204) {
                throw new Error(`No METAR available for ${icao} in the requested time window`);
            }

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const data = (await response.json()) as MetarData[];

            if (!Array.isArray(data) || data.length === 0 || !data[0]?.rawOb) {
                throw new Error(`No METAR returned for ${icao}`);
            }

            const rawMetar = data[0].rawOb.trim();
            this.latestMetars.set(actionId, rawMetar);
            this.latestMetarData.set(actionId, data[0]);

            // Extract wind speed/gust in KT (always drives colors & alert evaluation)
            const windMatch = rawMetar.match(
                /\b(\d{3}|VRB|CALM)(\d{1,3})(?:G(\d{2,3}))?KT\b/i
            );
            const speedNum = windMatch ? Number(windMatch[2]) : 0;
            const gustNum = windMatch && windMatch[3] ? Number(windMatch[3]) : 0;
            const gust = Math.max(speedNum, gustNum);

            this.latestGusts.set(actionId, gust);

            // Evaluate Icing & Operational Alert Mode
            const alertMode = this.evaluateAlertMode(rawMetar, data[0], gust);

            // Update Display
            await action.setTitle(this.formatDisplay(data[0], icao, settings));

            if (alertMode !== "none") {
                await this.updateKeyVisual(action, gust, alertMode, false, true);
                this.startPulse(actionId, action, gust, alertMode);
            } else {
                this.stopPulse(actionId);
                await this.updateKeyVisual(action, gust, "none", false, true);
            }

        } catch (error) {
            const message =
                error instanceof Error
                    ? `${error.name}: ${error.message}`
                    : String(error);

            console.error("METAR refresh error:", error);
            await action.setTitle(`${icao}\n${message.substring(0, 80)}`);
        }
    }

    private parseTempPart(part: string): number {
        return part.startsWith("M") ? -Number(part.slice(1)) : Number(part);
    }

    private extractTempCelsius(rawMetar?: string, data?: MetarData): number | undefined {
        if (typeof data?.temp === "number" && Number.isFinite(data.temp)) {
            return data.temp;
        }
        const body = rawMetar?.split(/\bRMK\b/)[0] ?? "";
        const tempMatch = body.match(/(?:^|\s)(M?\d{2})\/(M?\d{2})(?:\s|$)/);
        if (tempMatch) {
            return this.parseTempPart(tempMatch[1]);
        }
        return undefined;
    }

    private evaluateAlertMode(rawMetar: string, data: MetarData, gust: number): AlertMode {
        const body = rawMetar.split(/\bRMK\b/)[0];

        // 1. Parse Temperature & Dewpoint (C)
        let temp: number | undefined = typeof data.temp === "number" ? data.temp : undefined;
        let dewp: number | undefined = typeof data.dewp === "number" ? data.dewp : undefined;

        const tempMatch = body.match(/(?:^|\s)(M?\d{2})\/(M?\d{2})(?:\s|$)/);
        if (tempMatch) {
            if (temp === undefined) temp = this.parseTempPart(tempMatch[1]);
            if (dewp === undefined) dewp = this.parseTempPart(tempMatch[2]);
        }

        // 2. Hard temperature limit: Temp below -20C (-4F) -> Red-Blue Pulse
        if (temp !== undefined && temp < -20) {
            return "icing_pulse";
        }

        // 3. Immediate NO-GO WINDOW conditions (Red-Blue Pulse)
        if (/(?:^|\s)(?:\+|-|VC)?(?:FZRA|FZDZ|FZFG|PL|GS|GR|IC|SG|UP)(?:\s|$)/.test(body)) {
            return "icing_pulse";
        }

        const hasModOrHeavySnow = /(?:^|\s)(?:\+|)(?:SH)?SN(?:\s|$)/.test(body);
        const hasAnySnow = /(?:^|\s)(?:\+|-|VC)?(?:SH)?SN(?:\s|$)/.test(body);
        if (hasModOrHeavySnow || (hasAnySnow && temp !== undefined && temp > -2)) {
            return "icing_pulse";
        }

        const hasVisibleMoisture = /(?:^|\s)(?:\+|-|VC)?(?:SH|TS)?(?:RA|DZ|FG|BR)(?:\s|$)/.test(body);
        const ceilingLe500Matches = [...body.matchAll(/\b(BKN|OVC|VV)(\d{3})\b/g)];
        const hasCeilingLe500 = ceilingLe500Matches.some(m => Number(m[2]) <= 5);
        const anyMoistureOrLowCeiling = hasVisibleMoisture || hasCeilingLe500;

        if (anyMoistureOrLowCeiling && temp !== undefined && temp <= 2) {
            return "icing_pulse";
        }

        // 4. MODERATE Icing Conditions (Yellow-Blue Pulse)
        const hasLightSnow = /(?:^|\s)-(?:SH)?SN(?:\s|$)/.test(body);
        if (hasLightSnow && temp !== undefined && temp <= -2) {
            return "moderate_icing_pulse";
        }

        if (anyMoistureOrLowCeiling && temp !== undefined && temp >= 3 && temp <= 5) {
            return "moderate_icing_pulse";
        }

        if (
            !anyMoistureOrLowCeiling &&
            temp !== undefined &&
            dewp !== undefined &&
            temp <= 2 &&
            Math.abs(temp - dewp) <= 3
        ) {
            return "moderate_icing_pulse";
        }

        // 5. Red Pulse Conditions: Wind/gusts >= 24 kt OR any cloud/fog < 500 ft
        const anyCloudMatches = [...body.matchAll(/\b(FEW|SCT|BKN|OVC|VV)(\d{3})\b/g)];
        const hasCloudUnder500 = anyCloudMatches.some(m => Number(m[2]) < 5);
        const hasFog = /(?:^|\s)(?:\+|-|VC)?(?:FG|FZFG)(?:\s|$)/.test(body);

        if (gust >= 24 || hasCloudUnder500 || hasFog) {
            return "red_pulse";
        }

        return "none";
    }

    // ============================================================
    // GUST COLOR (0-16 kt Green, 17-23 kt Yellow, 24+ kt Red)
    // ============================================================

    private getGustColor(gust?: number): string {
        const g = Math.max(0, gust ?? 0);
        if (g < 17) return "#00c800"; // 0-16 kt = green
        if (g < 24) return "#ffff00"; // 17-23 kt = yellow
        return "#ff0000";             // 24+ kt = red
    }

    // ============================================================
    // TILE BACKGROUND
    // ============================================================

    private async updateKeyVisual(
        action: any,
        gust?: number,
        alertMode: AlertMode = "none",
        refreshing = false,
        pulseOn = true
    ): Promise<void> {
        let color = this.getGustColor(gust);
        let opacity = "1.0";

        if (refreshing) {
            const svg = `
                <svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
                    <rect width="144" height="144" rx="12" fill="${color}" />
                    <text x="72" y="82" text-anchor="middle" font-family="Segoe UI, Arial" font-size="58" font-weight="bold" fill="white">?</text>
                </svg>
            `;
            await action.setImage(`data:image/svg+xml,${encodeURIComponent(svg)}`);
            return;
        }

        if (alertMode === "icing_pulse") {
            color = pulseOn ? "#ff0000" : "#0055ff";
            opacity = "1.0";
        } else if (alertMode === "moderate_icing_pulse") {
            color = pulseOn ? "#ffff00" : "#0055ff";
            opacity = "1.0";
        } else if (alertMode === "red_pulse") {
            color = "#ff0000";
            opacity = pulseOn ? "1.0" : "0.45";
        }

        const svg = `
            <svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
                <rect width="144" height="144" rx="12" fill="${color}" opacity="${opacity}" />
            </svg>
        `;

        await action.setImage(`data:image/svg+xml,${encodeURIComponent(svg)}`);
    }

    // ============================================================
    // PULSE CONTROLLER
    // ============================================================

    private startPulse(
        actionId: string,
        action: any,
        gust: number,
        alertMode: AlertMode
    ): void {
        this.stopPulse(actionId);

        let pulseOn = true;

        const timer = setInterval(() => {
            pulseOn = !pulseOn;
            void this.updateKeyVisual(action, gust, alertMode, false, pulseOn);
        }, this.PULSE_INTERVAL_MS);

        this.pulseTimers.set(actionId, timer);
    }

    private stopPulse(actionId: string): void {
        const timer = this.pulseTimers.get(actionId);
        if (timer) {
            clearInterval(timer);
            this.pulseTimers.delete(actionId);
        }
    }

    // ============================================================
    // METAR DISPLAY FORMATTING
    // ============================================================

    private convertSpeedForDisplay(knots: number, unit: WindUnit): number {
        if (knots <= 0) return 0;
        if (unit === "MPH") {
            return Math.ceil(knots * MPH_PER_KT);
        }
        return Math.round(knots);
    }

    private formatDirection(rawDir: string, speedKt: number, format: WindDirFormat): string {
        const upper = rawDir.toUpperCase();
        if (speedKt === 0 || upper === "CALM") {
            return "CALM";
        }
        if (upper === "VRB") {
            return "VRB";
        }

        const numeric = Number(upper);
        if (!Number.isFinite(numeric)) {
            return upper;
        }

        const normalized = ((numeric % 360) + 360) % 360;
        if (format === "CARDINAL") {
            const idx = Math.floor(((normalized + 22.5) % 360) / 45);
            return CARDINALS_8[idx];
        }

        return `${normalized}\u00B0`;
    }

    private formatWindLine(data: MetarData, settings?: MetarSettings): string {
        const windUnit = this.getWindUnit(settings);
        const dirFormat = this.getWindDirFormat(settings);
        const showUnitSuffix = windUnit !== DEFAULT_SETTINGS.windUnit;

        const windMatch = data.rawOb?.match(
            /(?:^|\s)(\d{3}|VRB|CALM)(\d{1,3})(?:G(\d{2,3}))?KT(?:\s|$)/i
        );

        if (!windMatch) {
            return "Wind N/A";
        }

        const rawDir = windMatch[1].toUpperCase();
        const speedKt = Number(windMatch[2]);
        const gustKt = windMatch[3] ? Number(windMatch[3]) : undefined;

        const speedMph = speedKt > 0 ? Math.ceil(speedKt * MPH_PER_KT) : 0;
        const gustMph = gustKt !== undefined && gustKt > 0 ? Math.ceil(gustKt * MPH_PER_KT) : 0;

        if (speedMph > 100 || gustMph > 100) {
            return "HIGH";
        }

        if (speedKt === 0 || rawDir === "CALM") {
            return "CALM";
        }

        const dirLabel = this.formatDirection(rawDir, speedKt, dirFormat);
        const dispSpeed = this.convertSpeedForDisplay(speedKt, windUnit);
        const dispGust = gustKt !== undefined ? this.convertSpeedForDisplay(gustKt, windUnit) : undefined;

        const speedPart = `${dispSpeed}${dispGust !== undefined ? `G${dispGust}` : ""}`;
        return showUnitSuffix ? `${dirLabel} ${speedPart} ${windUnit}` : `${dirLabel} ${speedPart}`;
    }

    private formatVisibilityLine(data: MetarData): string {
        if (!data.rawOb) return "Vis N/A";
        const visibilityMatch = data.rawOb.match(
            /(?:^|\s)(\d+(?:\/\d+)?|\d+\s+\d+\/\d+)SM(?:\s|$)/
        );
        if (visibilityMatch) {
            return `${visibilityMatch[1]}SM`;
        }
        return "Vis N/A";
    }

    private formatConditionsLine(data: MetarData): string {
        const weatherMatch = data.rawOb?.match(
            /(?:^|\s)((?:\+|-|VC)?(?:TS(?:RA|SN|SG|GR|GS)?|SH(?:RA|SN|GR|GS)?|FZ(?:RA|DZ|FG)?|DZ|RA|SN|SG|IC|PL|GR|GS|BR|FG|FU|VA|DU|SA|HZ|PY))(?:\s|$)/
        );

        if (weatherMatch) {
            return weatherMatch[1];
        }
        if (data.rawOb?.match(/(?:^|\s)CLR(?:\s|$)/)) {
            return "CLR";
        }

        const cloudMatches = data.rawOb?.match(/\b(FEW|SCT|BKN|OVC|VV)(\d{3})\b/g);
        if (cloudMatches?.length) {
            const clouds = cloudMatches
                .map(cloud => {
                    const match = cloud.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3})$/);
                    if (!match) return null;
                    return {
                        cover: match[1],
                        base: Number(match[2]) * 100
                    };
                })
                .filter((c): c is { cover: string; base: number } => c !== null)
                .sort((a, b) => a.base - b.base);

            if (clouds.length > 0) {
                return `${clouds[0].cover} ${clouds[0].base}ft`;
            }
        }

        return "";
    }

    private formatTempLine(data: MetarData, settings?: MetarSettings): string {
        const tempC = this.extractTempCelsius(data.rawOb, data);
        if (tempC === undefined || !Number.isFinite(tempC)) {
            return "";
        }

        const unit = this.getTempUnit(settings);
        if (unit === "F") {
            const tempF = Math.round((tempC * 9) / 5 + 32);
            return `${tempF}\u00B0F`;
        }

        return `${Math.round(tempC)}\u00B0C`;
    }

    private formatDisplay(data: MetarData, icao: string, settings?: MetarSettings): string {
        const order = this.getLineOrder(settings);
        const lines: string[] = [];

        for (const key of order) {
            if (!this.isLineEnabled(settings, key)) continue;

            let value = "";
            switch (key) {
                case "icao":
                    value = icao;
                    break;
                case "wind":
                    value = this.formatWindLine(data, settings);
                    break;
                case "vis":
                    value = this.formatVisibilityLine(data);
                    break;
                case "conditions":
                    value = this.formatConditionsLine(data);
                    break;
                case "temp":
                    value = this.formatTempLine(data, settings);
                    break;
            }

            if (value) {
                lines.push(value);
            }
        }

        return lines.join("\n");
    }

    // ============================================================
    // CROSS-PLATFORM CLIPBOARD (WINDOWS & MACOS)
    // ============================================================

    private async copyToClipboard(text: string): Promise<void> {
        if (!text) return;

        const { execFile } = await import("node:child_process");

        await new Promise<void>((resolve, reject) => {
            let child;

            if (process.platform === "darwin") {
                child = execFile("/usr/bin/pbcopy", [], error => {
                    if (error) reject(error);
                    else resolve();
                });
            } else if (process.platform === "win32") {
                child = execFile(
                    "powershell.exe",
                    [
                        "-NoProfile",
                        "-NonInteractive",
                        "-Command",
                        "$input | Set-Clipboard"
                    ],
                    { windowsHide: true },
                    error => {
                        if (error) reject(error);
                        else resolve();
                    }
                );
            } else {
                reject(new Error(`Unsupported platform for clipboard: ${process.platform}`));
                return;
            }

            child.stdin?.on("error", reject);
            child.stdin?.end(text);
        });
    }
}