import { VenusPayload } from "./VenusPayload";

/**
 * Device power class selector (BLE command 0x15).
 *
 * Each Control firmware's 0x15 handler accepts only a fixed, model-specific set of wattages and
 * silently ignores the rest (verified by reading the handlers): Venus A 800/1200/1500,
 * Venus D 800/2200/2500, Venus E 3.0 600/800/2500. Selecting a class persists it to EEPROM and,
 * for 800 W, additionally clamps all schedule slot powers to 800 W. Wire payload is a little-endian
 * u16 starting at packet byte[4]. Views pass their own `powerClassOptions`; this constant is only a
 * fallback (the Venus D set).
 */
export const DEVICE_POWER_CLASS_OPTIONS = [800, 2200, 2500] as const;

/**
 * Class codes reported in STATE byte[71], read out of the Control firmware of every model. A code
 * means the same wattage wherever a model uses it. Code 2 is a locked class on Venus E v1/v2 and
 * older Venus D firmware, neither of which offers 600 W, so it highlights nothing there.
 */
export const DEVICE_POWER_CLASS_BY_CODE: Readonly<Record<number, number>> = {
    0: 2500,
    1: 800,
    2: 600,
    3: 2200,
    4: 1200,
    5: 1500,
};

export class DevicePowerClassControlPayload extends VenusPayload {
    public powerClass: number;

    constructor(powerClass: number) {
        super();
        this.powerClass = powerClass;
    }

    static FROM_BYTES(bytes: Uint8Array): DevicePowerClassControlPayload {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        return new DevicePowerClassControlPayload(view.getUint16(0, true));
    }

    toBytes(): Uint8Array {
        const buffer = new ArrayBuffer(2);
        const view = new DataView(buffer);

        view.setUint16(0, this.powerClass, true);

        return new Uint8Array(buffer);
    }
}
