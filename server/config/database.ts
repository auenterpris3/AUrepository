// server/config/database.ts

import mysql, { Pool, PoolOptions } from 'mysql2/promise';

const poolConfig: PoolOptions = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER ?? 'root',
  password: process.env.DB_PASSWORD ?? '',
  database: process.env.DB_NAME ?? 'au_corporation_db',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_LIMIT ?? 10),
  queueLimit: 0,
  charset: 'utf8mb4'
};

export const databasePool: Pool = mysql.createPool(poolConfig);
