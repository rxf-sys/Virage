const pad = (value: number) => String(value).padStart(2, '0');

/** Local time as `YYYY-MM-DD-HHMMSS`, so file names sort by age. */
export function fileTimestamp(date: Date): string {
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
  return `${day}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}
