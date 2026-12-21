/** Frontend descriptions for the Phloton diagnostic codes. */
type DiagnosticDefinition = { description: string; explanation: string };

const DIAGNOSTICS: Readonly<Record<number, DiagnosticDefinition>> = {
  0: {
    description: "Normal operation",
    explanation: "At the time of this report, the device had no primary diagnostic fault. Cooling and lid status are available separately.",
  },
  1: {
    description: "LM51772 I\u00b2C communication failure",
    explanation: "The controller could not communicate with the LM51772 power converter over its I2C connection during startup. The cooling power stage could not be initialized.",
  },
  2: {
    description: "LM51772 register configuration failure",
    explanation: "A configuration command to the LM51772 power converter failed during startup. The converter could not be configured or enabled for cooling.",
  },
  3: {
    description: "LM51772 register readback failure",
    explanation: "The controller could not read back one or more converter registers during its startup checks. It could not verify the converter's configuration.",
  },
  4: {
    description: "Initial current-limit verification failure",
    explanation: "The converter's initial current-limit setting could not be verified against the requested value. Cooling startup is stopped before the power stage is enabled.",
  },

  100: {
    description: "Flask-bottom temperature sensor failure",
    explanation: "The temperature sensor at the bottom of the flask returned an invalid reading at startup or repeatedly during operation. The controller stops cooling because this feedback is needed for temperature regulation.",
  },
  101: {
    description: "TEC current-limit verification failure",
    explanation: "The controller could not write or verify the requested TEC current limit while the converter was running. Cooling is stopped because the requested current cannot be confirmed.",
  },
  102: {
    description: "Converter startup failure",
    explanation: "The converter failed its final startup checks, such as configuration readback or enable-state verification. Cooling could not start successfully.",
  },
  103: {
    description: "PI control timing failure",
    explanation: "The temperature controller missed its scheduled control updates. Cooling is stopped because the control loop is no longer running at its required timing.",
  },
  104: {
    description: "Battery undervoltage",
    explanation: "Battery-pack voltage remained below the configured minimum for the required interval. Battery protection stops cooling until voltage recovery and the other operating conditions permit it.",
  },
  105: {
    description: "Invalid battery voltage measurement",
    explanation: "The controller received an invalid battery-voltage measurement. Cooling is paused while the battery voltage cannot be measured reliably.",
  },
  106: {
    description: "LM51772 nFAULT asserted",
    explanation: "The LM51772 power converter asserted its hardware fault output. Its internal status information identifies the specific converter fault.",
  },
  107: {
    description: "TEC disconnected",
    explanation: "Cooling was requested and converter voltage was present, but the measured current indicated that the thermoelectric cooler (TEC) circuit may be open or disconnected.",
  },
  108: {
    description: "Heatsink fan disconnected",
    explanation: "The heatsink fan was commanded on, but its current and speed feedback indicated that the fan may be electrically disconnected.",
  },
  109: {
    description: "Heatsink fan stalled",
    explanation: "The heatsink fan was commanded on but did not reach its expected rotational speed after allowing for startup. Its airflow may be reduced.",
  },
  110: {
    description: "Cold-side fan disconnected",
    explanation: "The cold-side fan was commanded on, but its electrical and speed feedback indicated a possible disconnection. Intentional fan-off periods are excluded.",
  },
  111: {
    description: "Cold-side fan stalled",
    explanation: "The cold-side fan did not achieve the expected rotational speed during a commanded-on interval. Air circulation inside the cold section may be reduced.",
  },
  112: {
    description: "Heatsink overtemperature",
    explanation: "The heatsink temperature reached the configured upper temperature limit. The controller uses a high-temperature interlock to protect the cooling system.",
  },
  113: {
    description: "Heatsink temperature sensor failure",
    explanation: "The heatsink temperature sensor produced an invalid reading, such as from a disconnected or shorted thermistor. The controller cannot reliably monitor heatsink temperature.",
  },
  114: {
    description: "TEC overcurrent",
    explanation: "Measured thermoelectric cooler (TEC) current exceeded its configured operating limit for the required interval.",
  },
  115: {
    description: "TEC overvoltage",
    explanation: "Measured converter output voltage exceeded the permitted voltage for the thermoelectric cooler (TEC).",
  },
  116: {
    description: "Battery overcurrent",
    explanation: "Measured battery current exceeded the configured battery charging or discharging limit.",
  },
  117: {
    description: "Battery overvoltage",
    explanation: "Measured battery-pack voltage exceeded its configured charging or operating limit.",
  },
  118: {
    description: "Cold-sink temperature excessively low",
    explanation: "The cold-side heatsink remained below its configured minimum temperature, indicating a potential freezing or icing condition.",
  },
  119: {
    description: "Flask temperature above permitted range",
    explanation: "The flask temperature remained above its permitted upper limit after allowing for applicable cooldown, lid-open and recovery conditions.",
  },
  120: {
    description: "Flask temperature below permitted range",
    explanation: "The flask temperature remained below its permitted lower limit during a qualified operating interval.",
  },
  121: {
    description: "Insufficient cooling rate",
    explanation: "The flask temperature was decreasing more slowly than expected for the measured operating conditions over a sustained interval.",
  },
  122: {
    description: "Temperature sensor stuck or implausible",
    explanation: "A temperature sensor returned readings that remained implausibly unchanged, or conflicted with established sensor checks during a thermal change.",
  },
  123: {
    description: "TEC current inconsistent with PI demand",
    explanation: "Measured TEC current remained inconsistent with the current limit requested and verified by the temperature control loop.",
  },
  124: {
    description: "Invalid TEC voltage measurement",
    explanation: "The converter output-voltage measurement was electrically invalid or failed its plausibility checks.",
  },
  125: {
    description: "Invalid TEC current measurement",
    explanation: "The TEC current-sense measurement was electrically invalid or failed its plausibility checks.",
  },
  126: {
    description: "Invalid battery current measurement",
    explanation: "The battery current-sense measurement was electrically invalid or failed its plausibility checks.",
  },
  127: {
    description: "Cold-sink temperature sensor failure",
    explanation: "The cold-side heatsink temperature sensor returned an invalid reading, which may indicate a disconnected or shorted thermistor.",
  },
  128: {
    description: "Flask-top temperature sensor failure",
    explanation: "The temperature sensor at the top of the flask returned an invalid reading on a unit configured with that sensor.",
  },
  129: {
    description: "Ambient temperature sensor failure",
    explanation: "The ambient temperature sensor returned an invalid reading. The device therefore cannot reliably report its surrounding air temperature.",
  },
  130: {
    description: "Charger detection inconsistency",
    explanation: "The detected charger connection repeatedly disagreed with validated charging measurements or expected charger behavior.",
  },
  131: {
    description: "Unexpected repeated Power presses",
    explanation: "The Power button input registered abnormal repeated presses or a qualified stuck-switch condition.",
  },
  132: {
    description: "Lid open for excessive duration",
    explanation: "The lid remained open longer than the configured warning interval while the unit was expected to maintain its payload temperature.",
  },

  201: {
    description: "SD card reset failure",
    explanation: "The SD card did not enter its required idle state during the reset attempts at startup. Storage initialization could not proceed normally.",
  },
  202: {
    description: "SD card CMD8 response invalid",
    explanation: "The SD card returned an unexpected interface-condition response or check pattern during initialization.",
  },
  203: {
    description: "SD card initialization failure",
    explanation: "The SD card failed its initialization sequence or did not become ready within the permitted attempts.",
  },
  204: {
    description: "SD card OCR read failure",
    explanation: "The controller could not read the SD card's operating-condition register, which is needed to confirm supported card conditions.",
  },
  205: {
    description: "SD card power-up failure",
    explanation: "The SD card's operating-condition status indicated that its power-up initialization was incomplete.",
  },
  206: {
    description: "SD card SPI timeout",
    explanation: "An SD card command, response or SPI data transfer took longer than its permitted timeout.",
  },
  207: {
    description: "SD card timing failure",
    explanation: "The timing mechanism used for SD card operations did not complete a requested delay.",
  },
  208: {
    description: "SD card block-size configuration failure",
    explanation: "The controller could not configure the required 512-byte block size on a standard-capacity SD card.",
  },
  209: {
    description: "SD card SPI busy timeout",
    explanation: "The SPI interface remained busy while the firmware was preparing to change the SD card transfer clock.",
  },
  211: {
    description: "SD boot sector read failure",
    explanation: "The controller could not read the SD card's first sector or the selected filesystem boot sector.",
  },
  212: {
    description: "Invalid partition-table signature",
    explanation: "The expected boot or partition-table signature was missing from the SD card.",
  },
  213: {
    description: "FAT32 partition unavailable",
    explanation: "The SD card's partition table did not contain a supported FAT32 filesystem partition.",
  },
  214: {
    description: "Invalid FAT32 boot parameters",
    explanation: "The FAT32 boot sector contained invalid or unsupported basic filesystem settings.",
  },
  215: {
    description: "Invalid FAT32 geometry",
    explanation: "One or more FAT32 filesystem layout values, such as volume size, FAT count or root cluster, were invalid.",
  },
  216: {
    description: "Invalid FAT32 data-region boundaries",
    explanation: "The calculated FAT32 data area extended beyond the valid boundaries of the card's filesystem volume.",
  },
  217: {
    description: "Invalid FAT32 cluster configuration",
    explanation: "The FAT32 cluster count, root cluster or file allocation table capacity was inconsistent with the recorded volume.",
  },
  221: {
    description: "SD journal full",
    explanation: "The device's persistent upload journal has run out of space for records that are still awaiting acknowledgment.",
  },
  222: {
    description: "SD journal read/write failure",
    explanation: "An SD card operation needed to read or write the persistent journal, checkpoint or clock information failed.",
  },
  223: {
    description: "SD journal corruption",
    explanation: "A stored journal record or checkpoint did not pass its integrity or consistency verification.",
  },
  224: {
    description: "Invalid journal acknowledgment",
    explanation: "An upload acknowledgment or storage request did not match the expected stream, sequence number or committed journal record.",
  },
  231: {
    description: "CSV data read failure",
    explanation: "The device could not read a CSV data sector while appending to or recovering its locally stored log.",
  },
  232: {
    description: "CSV data write failure",
    explanation: "Writing telemetry data to a CSV file sector on the SD card failed.",
  },
  233: {
    description: "CSV data verification failure",
    explanation: "A previously written CSV data sector could not be read back correctly or its contents differed from the expected data.",
  },
  234: {
    description: "CSV directory read failure",
    explanation: "The controller could not read the FAT32 directory entry that stores the CSV file's metadata.",
  },
  235: {
    description: "CSV directory write failure",
    explanation: "Writing or updating the FAT32 directory entry for the locally stored CSV file failed.",
  },
  236: {
    description: "CSV directory verification failure",
    explanation: "CSV file metadata, such as its filename, starting cluster or file size, failed a consistency or readback check.",
  },
  237: {
    description: "SD capture samples dropped",
    explanation: "The logging queue could not accept one or more new telemetry samples. Those samples may be absent from the stored record.",
  },
  238: {
    description: "Scheduled logging samples missed",
    explanation: "One or more scheduled telemetry capture intervals elapsed without the expected snapshot being recorded.",
  },

  301: {
    description: "RTOS assertion failure",
    explanation: "The FreeRTOS operating system detected an invalid internal condition through one of its configuration or runtime assertions.",
  },
  302: {
    description: "RTOS memory allocation failure",
    explanation: "The FreeRTOS operating system could not allocate the memory required for an operation.",
  },
  303: {
    description: "RTOS stack overflow",
    explanation: "A firmware task exceeded its allocated stack memory, triggering the operating system's stack-overflow detection.",
  },
  304: {
    description: "RTOS queue creation failure",
    explanation: "The firmware could not create a required queue used to exchange information between its tasks.",
  },
  305: {
    description: "RTOS task creation failure",
    explanation: "The operating system could not create one of the required control, storage or modem tasks.",
  },
  306: {
    description: "RTOS scheduler failure",
    explanation: "The operating system's task scheduler returned unexpectedly after startup.",
  },
  310: {
    description: "MCU hard fault",
    explanation: "The microcontroller entered its hard-fault exception handler after a serious processor exception. The retained exception details can identify its cause.",
  },
  311: {
    description: "MCU memory management fault",
    explanation: "The microcontroller detected an invalid or prohibited memory access.",
  },
  312: {
    description: "MCU bus fault",
    explanation: "The microcontroller detected a bus or memory-transfer error while accessing data or instructions.",
  },
  313: {
    description: "MCU usage fault",
    explanation: "The processor detected an invalid instruction or execution state.",
  },
  314: {
    description: "Watchdog reset",
    explanation: "The device's watchdog timer expired and caused a microcontroller reset because the required software activity did not complete in time.",
  },
  315: {
    description: "Brownout reset",
    explanation: "The microcontroller's reset information indicated a brownout or another supply-voltage-related reset.",
  },
  316: {
    description: "Unexpected MCU restart",
    explanation: "The microcontroller restarted during an expected operating session without a recognized intentional restart request.",
  },

  401: {
    description: "EC200U communication failure",
    explanation: "The EC200U cellular modem did not respond correctly to the firmware's command communication checks.",
  },
  402: {
    description: "SIM unavailable",
    explanation: "The cellular SIM was absent, inaccessible or had not reached the state required for communication.",
  },
  403: {
    description: "LTE network registration failure",
    explanation: "The cellular modem could not establish or maintain a usable LTE network registration during a communication session.",
  },
  404: {
    description: "PDP connection failure",
    explanation: "The modem could not activate or verify the packet-data context required for an internet connection.",
  },
  405: {
    description: "TLS connection failure",
    explanation: "The secure TLS connection could not be established because its configuration, certificate validation or connection setup failed.",
  },
  406: {
    description: "Anedya data upload failure",
    explanation: "A telemetry upload to Anedya or its required application acknowledgment failed after the configured retry attempts. Delivery of those records may be delayed.",
  },
  407: {
    description: "Heartbeat failure",
    explanation: "A scheduled device heartbeat did not receive its expected successful acknowledgment from the server.",
  },
  408: {
    description: "Modem UART buffer overrun",
    explanation: "The modem's receive buffer overflowed, which may have caused some incoming communication bytes to be lost.",
  },
  409: {
    description: "Time synchronization failure",
    explanation: "The firmware could not establish or validate the UTC clock reference needed to timestamp recorded telemetry.",
  },
  410: {
    description: "GNSS fix unavailable",
    explanation: "The device attempted to obtain a satellite-navigation position but did not acquire a valid fix within the allowed interval. This is a location advisory.",
  },
  411: {
    description: "Excessive upload backlog",
    explanation: "The number or age of telemetry records awaiting successful upload exceeded the configured warning threshold.",
  },
  412: {
    description: "Modem sleep/wake failure",
    explanation: "The cellular modem could not enter its requested low-power state or restore its radio functionality during the next communication session.",
  },
};

export function diagnosticDescription(code: string): string {
  return DIAGNOSTICS[Number(code)]?.description ?? "Unrecognized diagnostic code";
}

export function diagnosticExplanation(code: string): string {
  return DIAGNOSTICS[Number(code)]?.explanation ??
    "The device reported a diagnostic code that has no assigned explanation in the current catalogue.";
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

export function isDiagnosticVariable(name: string): boolean {
  return /^(fault status|fault code|diagnostic codes?)$/i.test(name.trim());
}

export type DiagnosticReport = {
  code: string;
  reports: number;
  lastReported: string;
};

export type DiagnosticHistoryPage = {
  reports: DiagnosticReport[];
  nextTo: number | null;
};

/** Summarise original diagnostic reports without averaging their codes. */
export function summarizeDiagnosticReports(
  points: readonly { datetime: string; value: unknown }[]
): DiagnosticReport[] {
  const reports = new Map<string, DiagnosticReport>();
  for (const point of points) {
    if (!Number.isFinite(Date.parse(point.datetime))) continue;

    for (const code of diagnosticCodes(point.value)) {
      const existing = reports.get(code);
      reports.set(code, {
        code,
        reports: (existing?.reports ?? 0) + 1,
        lastReported: existing && Date.parse(existing.lastReported) > Date.parse(point.datetime)
          ? existing.lastReported
          : point.datetime,
      });
    }
  }
  return Array.from(reports.values());
}
