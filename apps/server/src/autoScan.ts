/**
 * Parser for the text file of a VCDS Auto-Scan, in English and German.
 *
 * After a header with date, VIN and mileage there is a block per control unit. It starts with "Address 01: Engine"
 * and lists part number, component and coding. Units attached to it follow as "Subsystem 1 - Part No: …" with
 * lines of their own. Fault codes are left out, they stay in the original file.
 */
import type { CodedPart, ControlUnit } from '@virage/shared';
import { parseRecordedAt } from './vcds.js';

export interface ParsedScan {
  /** Local time without a zone. */
  scannedAt: string | null;
  mileageKm: number | null;
  units: ControlUnit[];
}

const ADDRESS = /^(?:Address|Adresse) ([0-9A-F]{2,4}): (.*?)(?:\s+(?:Labels?|Label-?datei):.*)?$/i;
const SUBSYSTEM = /^(?:Subsystem|Untersystem) (\d+) - (.*)$/i;
const PART_NUMBER = /(?:Part No|Teilenummer)(?: SW)?:\s*(.*?)(?=\s+(?:HW|Labels?|Label-?datei):|$)/i;
const COMPONENT = /^(?:Component|Bauteil)[^:]*:\s*(.*)$/i;
const CODING = /^(?:Coding|Codierung):\s*(.*)$/i;
const MILEAGE = /(?:Mileage|Kilometerstand|KM-Stand):\s*(\d+)\s*km/i;

/** Collapses the columns VCDS aligns with spaces; an empty field counts as missing. */
const clean = (text: string | undefined) => text?.replace(/\s+/g, ' ').trim() || null;

/** Reads the text of the file; without units it is no Auto-Scan. */
export function parseAutoScan(text: string): ParsedScan {
  const lines = text.split(/\r\n|\r|\n/).map((line) => line.trim());
  const units: ControlUnit[] = [];
  let current: CodedPart | undefined;

  for (const line of lines) {
    const address = ADDRESS.exec(line);
    if (address) {
      const unit: ControlUnit = { address: address[1]!.toUpperCase(), name: clean(address[2]) ?? '', partNumber: null, component: null, coding: null, subsystems: [] };
      units.push(unit);
      current = unit;
      continue;
    }
    const unit = units.at(-1);
    if (!unit || !current) continue;
    const subsystem = SUBSYSTEM.exec(line);
    if (subsystem) {
      const attached = { number: Number(subsystem[1]), partNumber: clean(PART_NUMBER.exec(subsystem[2]!)?.[1]), component: null, coding: null };
      unit.subsystems.push(attached);
      current = attached;
      continue;
    }
    // The first line of a kind counts: texts of fault codes further down may look alike.
    current.partNumber ??= /^(?:Part No|Teilenummer)/i.test(line) ? clean(PART_NUMBER.exec(line)?.[1]) : null;
    current.component ??= clean(COMPONENT.exec(line)?.[1]);
    current.coding ??= clean(CODING.exec(line)?.[1]);
  }

  const mileage = MILEAGE.exec(text)?.[1];
  return {
    scannedAt: parseRecordedAt((lines.find((line) => line !== '') ?? '').split(',').map((cell) => cell.trim())),
    // Zero is what VCDS writes when the instrument cluster did not tell.
    mileageKm: mileage ? Number(mileage) || null : null,
    units,
  };
}
