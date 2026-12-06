/**
 * The mysql2 connection options every exporter uses, whatever machine runs it.
 *
 * `timezone: 'Z'`: mysql2 turns DATE and DATETIME values into JS Dates in UTC,
 * not in the time zone of the machine. In the machine's zone an export on a
 * Windows PC in Brussels moved every date before 1892 by Brussels' local mean
 * time (+00:17:30): 1802-01-01 came out as 1801-12-31T23:42:30.000Z. The
 * containers and metanull3 run in UTC, so their packages do not change.
 *
 *   mysql.createConnection({ ...MYSQL_CONNECTION_OPTIONS, host, port, user, password, database })
 */
export const MYSQL_CONNECTION_OPTIONS = Object.freeze({ timezone: 'Z' })
