// Pure, DB-free decode/validate for the HIP CMi681S fingerprint device's
// "message B" (the 68-byte scan record the device pushes over TCP). Byte
// layout per claude_prompt.txt §1, confirmed against the task's own three
// real samples by hand before writing this (see device-scan-decoder.spec.ts).
//
// Message A/C are fixed-byte handshake frames (not decoded data) -- they
// live in device-receiver.service.ts next to the TCP connection handling
// that actually sends them, not here.
export const MESSAGE_B_LENGTH = 68;
const MESSAGE_B_MAGIC_0 = 0x33;
const MESSAGE_B_MAGIC_1 = 0x99;
const MESSAGE_B_LENGTH_FIELD_VALUE = 52;

export interface DecodedMessageB {
  machineNo: number;
  deviceUserCode: number;
  /** The device's own clock reading, Thailand local time, taken as +07:00 (no DST, no IANA zone -- same convention as common/bangkok-time.util.ts). */
  scannedAt: Date;
  devicePort: number;
  deviceIp: string;
  deviceId: string;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

// Returns null for anything that fails validation -- never throws. Callers
// (the receiver) treat null as "invalid message", per claude_prompt.txt §4.2
// ("If the message is invalid ... send nothing more, close, and log the
// reason").
export function decodeMessageB(buf: Buffer): DecodedMessageB | null {
  if (buf.length !== MESSAGE_B_LENGTH) return null;
  if (buf[0] !== MESSAGE_B_MAGIC_0 || buf[1] !== MESSAGE_B_MAGIC_1) return null;

  const lengthField = buf.readUInt32LE(0x08);
  if (lengthField !== MESSAGE_B_LENGTH_FIELD_VALUE) return null;

  const machineNo = buf.readUInt32LE(0x0c);
  const deviceUserCode = buf.readUInt32LE(0x1c);

  const seconds = buf.readUInt8(0x12);
  const v = buf.readUInt32LE(0x20);
  const year = v & 0xfff;
  const month = (v >> 12) & 0xf;
  const day = (v >> 16) & 0x1f;
  const hour = (v >> 21) & 0x1f;
  const minute = (v >> 26) & 0x3f;
  // Built as an explicit +07:00 instant, not a local-machine-timezone Date
  // constructor call -- the device's clock is Thailand local time regardless
  // of what timezone this process happens to run in.
  const scannedAt = new Date(
    `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(seconds)}+07:00`,
  );
  if (Number.isNaN(scannedAt.getTime())) return null;

  const devicePort = buf.readUInt16LE(0x26);
  const deviceIp = `${buf[0x2b]}.${buf[0x2a]}.${buf[0x29]}.${buf[0x28]}`;

  let end = 0x2c;
  while (end < buf.length && buf[end] !== 0x00) end += 1;
  const deviceId = buf.slice(0x2c, end).toString('ascii');

  return { machineNo, deviceUserCode, scannedAt, devicePort, deviceIp, deviceId };
}
