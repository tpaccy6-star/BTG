import { Sequelize } from 'sequelize';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '.env') });

const sqliteStoragePath = path.resolve(__dirname, 'database.sqlite');

function createSqliteSequelize() {
  return new Sequelize({
    dialect: 'sqlite',
    storage: sqliteStoragePath,
    logging: false
  });
}

let sequelize;

const databaseUrl = (process.env.DATABASE_URL || process.env.DB)?.trim();

if (databaseUrl) {
  const requiresSsl =
    process.env.NODE_ENV === 'production' ||
    /render\.com|neon\.tech|sslmode=require/i.test(databaseUrl);

  let pgSequelize = null;
  try {
    pgSequelize = new Sequelize(databaseUrl, {
      dialect: 'postgres',
      logging: false,
      pool: {
        max: Number(process.env.DB_POOL_MAX) || 15,
        min: Number(process.env.DB_POOL_MIN) || 2,
        acquire: 20000,
        idle: 10000,
        evict: 5000
      },
      dialectOptions: {
        keepAlive: true,
        keepAliveInitialDelayMillis: 10000,
        ...(requiresSsl
          ? {
              ssl: {
                require: true,
                rejectUnauthorized: false
              }
            }
          : {}),
        connectionTimeoutMillis: 15000
      }
    });
    await pgSequelize.authenticate();
    sequelize = pgSequelize;
    console.log('Database connected: PostgreSQL');
  } catch (err) {
    if (pgSequelize) {
      await pgSequelize.close().catch(() => {});
    }
    if (process.env.REQUIRE_POSTGRES === 'true') {
      throw err;
    }
    const reason = err?.parent?.code || err?.original?.code || err?.message || 'connection error';
    console.warn(
      `PostgreSQL connection unavailable (${reason}); falling back to local SQLite (${sqliteStoragePath}).`
    );
    sequelize = createSqliteSequelize();
  }
} else {
  sequelize = createSqliteSequelize();
}

export default sequelize;
