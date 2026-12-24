import { createConnection } from 'mysql2/promise';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve('Backend/.env') });

(async () => {
  try {
    const conn = await createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASS,
      database: process.env.DB_NAME,
    });
    const [info] = await conn.query('SELECT CURRENT_USER() AS user, DATABASE() AS db');
    console.log('CURRENT_USER, DATABASE:', info[0]);
    const [tables] = await conn.query('SHOW TABLES');
    console.log('TABLES:', tables.map(t => Object.values(t)[0]));
    await conn.end();
  } catch (e) {
    console.error('ERROR:', e.message);
    process.exit(1);
  }
})();
