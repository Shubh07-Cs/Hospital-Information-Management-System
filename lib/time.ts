export const TZ = "Asia/Kolkata";
/** SQL expression for "today" in hospital timezone */
export const SQL_TODAY = `(now() AT TIME ZONE '${TZ}')::date`;
