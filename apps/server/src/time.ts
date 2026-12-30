const pad = (value: number) => String(value).padStart(2, '0');

/** Local time as `YYYY-MM-DD-HHMMSS`, so file names sort by age. */
export function fileTimestamp(date: Date): string {
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
  return `${day}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/** The time in a file name that contains one written by `fileTimestamp`. */
export function parseFileTimestamp(name: string): Date | undefined {
  const parts = /(\d{4})-(\d{2})-(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(name)?.slice(1).map(Number);
  if (!parts) return undefined;
  const [year = 0, month = 1, day = 1, hours = 0, minutes = 0, seconds = 0] = parts;
  return new Date(year, month - 1, day, hours, minutes, seconds);
}
