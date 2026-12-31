/** Suggested name for a device that is set up in this browser. */
export function deviceName(userAgent: string): string {
  const devices: [RegExp, string][] = [
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Macintosh/, 'Mac'],
    [/Windows/, 'Windows-PC'],
    [/Linux/, 'Linux-PC'],
  ];
  return devices.find(([pattern]) => pattern.test(userAgent))?.[1] ?? 'Mein Gerät';
}
