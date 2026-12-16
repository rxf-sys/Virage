import { ObdError, type ObdTransport } from './elm327';

/*
 * Minimal Web Bluetooth typings for what this module uses. The DOM lib does not ship them and
 * @types/web-bluetooth would be an extra dependency for a handful of members.
 */
interface BleCharacteristic extends EventTarget {
  uuid: string;
  value: DataView | null;
  properties: { write: boolean; writeWithoutResponse: boolean; notify: boolean; indicate: boolean };
  startNotifications(): Promise<BleCharacteristic>;
  stopNotifications(): Promise<BleCharacteristic>;
  writeValue(value: BufferSource): Promise<void>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
}
interface BleService {
  uuid: string;
  getCharacteristics(): Promise<BleCharacteristic[]>;
}
interface BleServer {
  connected: boolean;
  connect(): Promise<BleServer>;
  disconnect(): void;
  getPrimaryServices(): Promise<BleService[]>;
}
interface BleDevice extends EventTarget {
  name?: string;
  gatt?: BleServer;
}
interface BluetoothApi {
  requestDevice(options: { acceptAllDevices: boolean; optionalServices: (string | number)[] }): Promise<BleDevice>;
}

/**
 * GATT services used by common BLE OBD adapters (ELM327 clones, Vgate iCar, OBDLink CX and similar).
 * Web Bluetooth only exposes services listed here.
 */
export const OBD_SERVICES: (string | number)[] = [
  0xfff0,
  0xffe0,
  0x18f0,
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
];

const getBluetooth = (): BluetoothApi | undefined =>
  (globalThis.navigator as Navigator & { bluetooth?: BluetoothApi } | undefined)?.bluetooth;

export const isBluetoothAvailable = () => getBluetooth() !== undefined;

const REPLY_TIMEOUT_MS = 8000;

/** ELM327 over BLE: writes commands to one characteristic and collects notifications until the ">" prompt. */
export class BluetoothTransport implements ObdTransport {
  private buffer = '';
  private pending: { resolve: (reply: string) => void; reject: (error: Error) => void; timer: number } | null = null;
  private readonly decoder = new TextDecoder();
  private readonly encoder = new TextEncoder();

  private constructor(
    readonly deviceName: string,
    private readonly server: BleServer,
    private readonly notify: BleCharacteristic,
    private readonly write: BleCharacteristic,
  ) {
    notify.addEventListener('characteristicvaluechanged', this.onValue);
  }

  /** Opens the browser's device picker; must run from a user gesture. */
  static async connect(): Promise<BluetoothTransport> {
    const bluetooth = getBluetooth();
    if (!bluetooth) {
      throw new ObdError('Dieser Browser unterstützt kein Web Bluetooth. Nutze Chrome oder Edge am Rechner oder unter Android.');
    }
    const device = await bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: OBD_SERVICES });
    if (!device.gatt) throw new ObdError('Das Gerät bietet keine Bluetooth-LE-Dienste an.');
    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();
    for (const service of services) {
      const characteristics = await service.getCharacteristics();
      const notify = characteristics.find((c) => c.properties.notify || c.properties.indicate);
      const write = characteristics.find((c) => c.properties.write || c.properties.writeWithoutResponse);
      if (notify && write) {
        await notify.startNotifications();
        return new BluetoothTransport(device.name ?? 'OBD-Adapter', server, notify, write);
      }
    }
    server.disconnect();
    throw new ObdError(
      'Auf diesem Gerät wurde kein OBD-Datenkanal gefunden. Manche Adapter (z. B. Carly) sprechen nur mit ihrer eigenen App.',
    );
  }

  private readonly onValue = (event: Event) => {
    const value = (event.target as BleCharacteristic).value;
    if (!value) return;
    this.buffer += this.decoder.decode(value);
    const prompt = this.buffer.indexOf('>');
    if (prompt >= 0 && this.pending) {
      const reply = this.buffer.slice(0, prompt + 1);
      this.buffer = this.buffer.slice(prompt + 1);
      const { resolve, timer } = this.pending;
      this.pending = null;
      window.clearTimeout(timer);
      resolve(reply);
    }
  };

  async send(command: string): Promise<string> {
    if (!this.server.connected) throw new ObdError('Die Bluetooth-Verbindung wurde getrennt.');
    if (this.pending) throw new ObdError('Es läuft bereits eine Anfrage.');
    this.buffer = '';
    const reply = new Promise<string>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending = null;
        reject(new ObdError(`Keine Antwort auf ${command} vom Adapter.`));
      }, REPLY_TIMEOUT_MS);
      this.pending = { resolve, reject, timer };
    });
    const bytes = this.encoder.encode(`${command}\r`);
    if (this.write.properties.writeWithoutResponse && this.write.writeValueWithoutResponse) {
      await this.write.writeValueWithoutResponse(bytes);
    } else {
      await this.write.writeValue(bytes);
    }
    return reply;
  }

  async close(): Promise<void> {
    this.notify.removeEventListener('characteristicvaluechanged', this.onValue);
    if (this.pending) {
      window.clearTimeout(this.pending.timer);
      this.pending.reject(new ObdError('Verbindung beendet.'));
      this.pending = null;
    }
    if (this.server.connected) {
      await this.notify.stopNotifications().catch(() => undefined);
      this.server.disconnect();
    }
  }
}
