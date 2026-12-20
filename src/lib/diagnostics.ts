/** Frontend descriptions for the Phloton diagnostic codes. */
const DIAGNOSTIC_DESCRIPTIONS: Readonly<Record<number, string>> = {
  0: "Normal operation",
  1: "LM51772 I\u00b2C communication failure",
  2: "LM51772 register configuration failure",
  3: "LM51772 register readback failure",
  4: "Initial current-limit verification failure",

  100: "Flask-bottom temperature sensor failure",
  101: "TEC current-limit verification failure",
  102: "Converter startup failure",
  103: "PI control timing failure",
  104: "Battery undervoltage",
  105: "Invalid battery voltage measurement",
  106: "LM51772 nFAULT asserted",
  107: "TEC disconnected",
  108: "Heatsink fan disconnected",
  109: "Heatsink fan stalled",
  110: "Cold-side fan disconnected",
  111: "Cold-side fan stalled",
  112: "Heatsink overtemperature",
  113: "Heatsink temperature sensor failure",
  114: "TEC overcurrent",
  115: "TEC overvoltage",
  116: "Battery overcurrent",
  117: "Battery overvoltage",
  118: "Cold-sink temperature excessively low",
  119: "Flask temperature above permitted range",
  120: "Flask temperature below permitted range",
  121: "Insufficient cooling rate",
  122: "Temperature sensor stuck or implausible",
  123: "TEC current inconsistent with PI demand",
  124: "Invalid TEC voltage measurement",
  125: "Invalid TEC current measurement",
  126: "Invalid battery current measurement",
  127: "Cold-sink temperature sensor failure",
  128: "Flask-top temperature sensor failure",
  129: "Ambient temperature sensor failure",
  130: "Charger detection inconsistency",
  131: "Unexpected repeated Power presses",
  132: "Lid open for excessive duration",

  201: "SD card reset failure",
  202: "SD card CMD8 response invalid",
  203: "SD card initialization failure",
  204: "SD card OCR read failure",
  205: "SD card power-up failure",
  206: "SD card SPI timeout",
  207: "SD card timing failure",
  208: "SD card block-size configuration failure",
  209: "SD card SPI busy timeout",
  211: "SD boot sector read failure",
  212: "Invalid partition-table signature",
  213: "FAT32 partition unavailable",
  214: "Invalid FAT32 boot parameters",
  215: "Invalid FAT32 geometry",
  216: "Invalid FAT32 data-region boundaries",
  217: "Invalid FAT32 cluster configuration",
  221: "SD journal full",
  222: "SD journal read/write failure",
  223: "SD journal corruption",
  224: "Invalid journal acknowledgment",
  231: "CSV data read failure",
  232: "CSV data write failure",
  233: "CSV data verification failure",
  234: "CSV directory read failure",
  235: "CSV directory write failure",
  236: "CSV directory verification failure",
  237: "SD capture samples dropped",
  238: "Scheduled logging samples missed",

  301: "RTOS assertion failure",
  302: "RTOS memory allocation failure",
  303: "RTOS stack overflow",
  304: "RTOS queue creation failure",
  305: "RTOS task creation failure",
  306: "RTOS scheduler failure",
  310: "MCU hard fault",
  311: "MCU memory management fault",
  312: "MCU bus fault",
  313: "MCU usage fault",
  314: "Watchdog reset",
  315: "Brownout reset",
  316: "Unexpected MCU restart",

  401: "EC200U communication failure",
  402: "SIM unavailable",
  403: "LTE network registration failure",
  404: "PDP connection failure",
  405: "TLS connection failure",
  406: "Anedya data upload failure",
  407: "Heartbeat failure",
  408: "Modem UART buffer overrun",
  409: "Time synchronization failure",
  410: "GNSS fix unavailable",
  411: "Excessive upload backlog",
  412: "Modem sleep/wake failure",
};

export function diagnosticDescription(code: string): string {
  return DIAGNOSTIC_DESCRIPTIONS[Number(code)] ?? "Unrecognized diagnostic code";
}

/**
 * Accept the current single snapshot code and numeric lists represented
 * as an array, a JSON array string, or a delimited string. Preserve an
 * unrecognized value so an unfamiliar diagnostic is still visible.
 */
export function diagnosticCodes(value: unknown): string[] {
  if (value == null) return [];

  let values: unknown[] = Array.isArray(value) ? value : [value];
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) return [];

    if (text.startsWith("[")) {
      try {
        const parsed: unknown = JSON.parse(text);
        if (Array.isArray(parsed)) values = parsed;
      } catch {
        // Preserve a malformed or unfamiliar code as received.
      }
    } else if (/^\d+(?:\.0+)?(?:[\s,;|]+\d+(?:\.0+)?)*$/.test(text)) {
      values = text.split(/[\s,;|]+/);
    }
  }

  const codes = Array.from(new Set(values.flatMap((item) => {
    if (typeof item === "number") {
      return Number.isFinite(item) ? [String(item)] : [];
    }
    if (typeof item !== "string") return [];
    const text = item.trim();
    if (!text) return [];
    return /^\d+(?:\.0+)?$/.test(text) ? [String(Number(text))] : [text];
  })));

  // Zero means normal operation. If nonzero codes are also supplied, show
  // the active diagnostics instead of a contradictory normal indication.
  const active = codes.filter((code) => code !== "0");
  return active.length > 0 ? active : codes;
}
