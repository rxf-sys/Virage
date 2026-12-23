/** English value names of VCDS in German. The key is the name without "IDE" number, case and punctuation. */
const NAMES: Record<string, string> = {
  'engine speed': 'Motordrehzahl',
  rpm: 'Motordrehzahl',
  "rpm's": 'Motordrehzahl',
  'vehicle speed': 'Geschwindigkeit',
  speed: 'Geschwindigkeit',
  boost: 'Ladedruck',
  'boost pressure': 'Ladedruck',
  'charge pressure': 'Ladedruck',
  'charge air pressure': 'Ladedruck',
  'intake manifold pressure': 'Saugrohrdruck',
  'fuel rail pressure': 'Raildruck',
  'fuel pressure': 'Kraftstoffdruck',
  'high pressure fuel system pressure': 'Kraftstoff-Hochdruck',
  'low pressure fuel system pressure': 'Kraftstoff-Niederdruck',
  'oil temperature': 'Öltemperatur',
  'engine oil temperature': 'Öltemperatur',
  'oil pressure': 'Öldruck',
  'coolant temperature': 'Kühlmitteltemperatur',
  'engine coolant temperature': 'Kühlmitteltemperatur',
  'intake air temperature': 'Ansauglufttemperatur',
  'charge air temperature': 'Ladelufttemperatur',
  'ambient temperature': 'Außentemperatur',
  'exhaust gas temperature': 'Abgastemperatur',
  'mass air flow': 'Luftmasse',
  'air mass': 'Luftmasse',
  'intake air mass': 'Luftmasse',
  'engine load': 'Motorlast',
  load: 'Motorlast',
  'engine torque': 'Motordrehmoment',
  'ignition timing': 'Zündwinkel',
  'ignition angle': 'Zündwinkel',
  'timing angle': 'Zündwinkel',
  'injection timing': 'Einspritzzeit',
  'injection time': 'Einspritzzeit',
  'throttle position': 'Drosselklappenstellung',
  'throttle valve position': 'Drosselklappenstellung',
  'throttle valve angle': 'Drosselklappenwinkel',
  'accelerator pedal position': 'Fahrpedalstellung',
  'accelerator position': 'Fahrpedalstellung',
  lambda: 'Lambda',
  'lambda value': 'Lambda',
  'wastegate duty cycle': 'Tastverhältnis Wastegate',
  'battery voltage': 'Batteriespannung',
  'gear engaged': 'Eingelegter Gang',
  'selected gear': 'Eingelegter Gang',
};

const SUFFIXES: Record<string, string> = {
  actual: 'Ist',
  'actual value': 'Ist',
  specified: 'Soll',
  'specified value': 'Soll',
  target: 'Soll',
  requested: 'Soll',
};

const SUFFIX = new RegExp(`^(.+?)[\\s:,;(-]+(${Object.keys(SUFFIXES).toSorted((a, b) => b.length - a.length).join('|')})\\)?$`);

/** The German name of a measured value; names that are not known, such as those of a German VCDS, stay as they are. */
export function germanChannelName(name: string): string {
  const key = name
    .replace(/^IDE\d+[\s:-]*/i, '')
    .trim()
    .toLowerCase();
  const whole = NAMES[key];
  if (whole) return whole;
  const [, base = '', suffix = ''] = SUFFIX.exec(key) ?? [];
  const known = NAMES[base];
  return known ? `${known} ${SUFFIXES[suffix]}` : name;
}
