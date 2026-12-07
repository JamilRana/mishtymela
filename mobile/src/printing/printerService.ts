import { PermissionsAndroid, Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import RNBluetoothClassic, { type BluetoothDevice } from "react-native-bluetooth-classic";
import TcpSocket from "react-native-tcp-socket";
import { captureRef } from "react-native-view-shot";
import { decode } from "fast-png";
import type { SheetRef } from "@/printing/ReceiptSheet";
import { base64ToBytes, buildRasterCommands, bytesToBase64, toMonochrome } from "@/printing/escposRaster";

export type PrinterMode = "none" | "bluetooth" | "wifi";

export interface PrinterSettings {
  mode: PrinterMode;
  btAddress?: string;
  btName?: string;
  host?: string;
  port: number;
  /** Printable width in dots. 58 mm paper prints 48 mm = 384 dots. */
  widthDots: number;
}

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = { mode: "none", port: 9100, widthDots: 384 };
const SETTINGS_KEY = "printer.settings.v1";

export class PrintError extends Error {}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function loadPrinterSettings(): Promise<PrinterSettings> {
  try {
    const raw = await SecureStore.getItemAsync(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PRINTER_SETTINGS };
    return { ...DEFAULT_PRINTER_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PRINTER_SETTINGS };
  }
}

export async function savePrinterSettings(s: PrinterSettings): Promise<void> {
  await SecureStore.setItemAsync(SETTINGS_KEY, JSON.stringify(s));
}

async function ensureBluetoothPermission(): Promise<void> {
  if (Platform.OS !== "android" || Number(Platform.Version) < 31) return;
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
  if (res !== PermissionsAndroid.RESULTS.GRANTED) {
    throw new PrintError("ব্লুটুথের অনুমতি দিন (ফোন সেটিংস > অ্যাপ > অনুমতি)।");
  }
}

async function ensureBluetoothOn(): Promise<void> {
  if (await RNBluetoothClassic.isBluetoothEnabled()) return;
  const ok = await RNBluetoothClassic.requestBluetoothEnabled().catch(() => false);
  if (!ok) throw new PrintError("ব্লুটুথ চালু করুন।");
}

/** Printers must be paired once in the phone's Bluetooth settings; this lists them. */
export async function listPairedPrinters(): Promise<Array<{ name: string; address: string }>> {
  await ensureBluetoothPermission();
  await ensureBluetoothOn();
  const devices = await RNBluetoothClassic.getBondedDevices();
  return devices.map((d) => ({ name: d.name || d.address, address: d.address }));
}

async function sendBluetooth(address: string, bytes: Uint8Array): Promise<void> {
  await ensureBluetoothPermission();
  await ensureBluetoothOn();
  let device: BluetoothDevice | null = null;
  try {
    try {
      device = await RNBluetoothClassic.connectToDevice(address);
    } catch {
      // Some printers only accept the insecure serial profile.
      device = await RNBluetoothClassic.connectToDevice(address, { secureSocket: false });
    }
    const CHUNK = 480;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      await device.write(bytesToBase64(bytes.subarray(i, i + CHUNK)), "base64");
      await sleep(25); // small printers have small buffers
    }
    await sleep(300);
  } catch (e: any) {
    throw new PrintError(`ব্লুটুথে প্রিন্ট হয়নি: ${e?.message || "প্রিন্টার চালু ও কাছে আছে কি না দেখুন।"}`);
  } finally {
    try {
      await device?.disconnect();
    } catch {
      // ignore
    }
  }
}

function sendWifi(host: string, port: number, bytes: Uint8Array): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let finished = false;
    let written = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // eslint-disable-next-line prefer-const
    let socket: ReturnType<typeof TcpSocket.createConnection> | undefined;

    const finish = (err?: Error) => {
      if (finished) return;
      finished = true;
      if (timer) clearTimeout(timer);
      try {
        socket?.destroy();
      } catch {
        // ignore
      }
      if (err) reject(new PrintError(`ওয়াই-ফাইয়ে প্রিন্ট হয়নি: ${err.message}`));
      else resolve();
    };

    const writeFrom = (offset: number) => {
      if (offset >= bytes.length) {
        written = true;
        setTimeout(() => finish(), 300); // let the printer read everything before closing
        return;
      }
      socket?.write(bytes.subarray(offset, offset + 2048), undefined, (err) =>
        err ? finish(err) : writeFrom(offset + 2048)
      );
    };

    timer = setTimeout(() => finish(new Error("প্রিন্টার সাড়া দেয়নি (IP ও ওয়াই-ফাই দেখুন)।")), 10000);
    socket = TcpSocket.createConnection({ host, port }, () => writeFrom(0));
    socket.on("error", (e) => finish(e instanceof Error ? e : new Error(String(e))));
    socket.on("close", () => {
      if (!written) finish(new Error("প্রিন্টার সংযোগ বন্ধ করে দিয়েছে।"));
    });
  });
}

async function sendBytes(bytes: Uint8Array, s: PrinterSettings): Promise<void> {
  if (s.mode === "bluetooth") {
    if (!s.btAddress) throw new PrintError("ব্লুটুথ প্রিন্টার বেছে নেওয়া হয়নি।");
    return sendBluetooth(s.btAddress, bytes);
  }
  if (s.mode === "wifi") {
    if (!s.host) throw new PrintError("প্রিন্টারের IP ঠিকানা দেওয়া হয়নি।");
    return sendWifi(s.host.trim(), s.port || 9100, bytes);
  }
  throw new PrintError("প্রিন্টার সেট করা নেই।");
}

/** Takes a picture of the rendered receipt view and sends it to the configured printer. */
export async function printReceiptView(view: SheetRef | null, settings: PrinterSettings): Promise<void> {
  if (!view) throw new PrintError("রসিদ প্রস্তুত নয়, আবার চেষ্টা করুন।");
  const b64 = await captureRef(view, { format: "png", result: "base64" });
  const png = decode(base64ToBytes(b64));
  if ((png as any).palette) throw new PrintError("রসিদের ছবি পড়া যায়নি।");
  const mono = toMonochrome(
    { width: png.width, height: png.height, data: png.data, channels: png.channels, depth: png.depth },
    settings.widthDots
  );
  await sendBytes(buildRasterCommands(mono), settings);
}
