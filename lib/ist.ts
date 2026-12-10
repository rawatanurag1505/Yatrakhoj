// India Standard Time is UTC+5:30 with no daylight saving. Shift a moment by it, then read the result with the getUTC* methods or toISOString.
export const IST = 330 * 60_000;
export const istDate = (t: number | Date) => new Date(+t + IST);
export const istDay = (t: number | Date) => istDate(t).toISOString().slice(0, 10); // yyyy-mm-dd
