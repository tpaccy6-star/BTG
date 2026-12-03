import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { QueryTypes, Sequelize } from 'sequelize';
import dotenv from 'dotenv';
dotenv.config();

import sequelize from './database.js';
import models from './models.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function coerceValue(value, attrDef) {
  if (value === undefined || value === null) return null;
  const typeKey = attrDef?.type?.key || attrDef?.type?.constructor?.key || '';
  if (typeKey === 'BOOLEAN') {
    return value === true || value === 1 || value === '1' || value === 'true';
  }
  return value;
}

function mapSqliteRow(Model, row) {
  const mapped = {};
  for (const [attrName, attrDef] of Object.entries(Model.rawAttributes)) {
    const colName = attrDef.field || attrName;
    if (Object.prototype.hasOwnProperty.call(row, colName)) {
      mapped[attrName] = coerceValue(row[colName], attrDef);
    } else if (Object.prototype.hasOwnProperty.call(row, attrName)) {
      mapped[attrName] = coerceValue(row[attrName], attrDef);
    }
  }
  return mapped;
}

const migrateData = async () => {
  const databaseUrl = (process.env.DATABASE_URL || process.env.DB)?.trim();
  if (!databaseUrl) {
    console.error('ERROR: Neither DATABASE_URL nor DB is set in Backend/.env.');
    process.exit(1);
  }

  if (sequelize.getDialect() !== 'postgres') {
    console.error(`ERROR: Active Sequelize dialect is "${sequelize.getDialect()}", expected "postgres". Check Backend/.env.`);
    process.exit(1);
  }

  const sqlitePath = path.resolve(__dirname, 'database.sqlite');
  if (!fs.existsSync(sqlitePath)) {
    console.error(`ERROR: SQLite file not found at ${sqlitePath}`);
    process.exit(1);
  }

  const sqliteDb = new Sequelize({
    dialect: 'sqlite',
    storage: sqlitePath,
    logging: false
  });

  try {
    await sqliteDb.authenticate();
    await sequelize.authenticate();
    console.log('Connected to SQLite and Neon PostgreSQL.');

    // Reset target schema cleanly so SQLite UUIDs and foreign keys migrate 1:1
    await sequelize.sync({ force: true });
    console.log('Target PostgreSQL tables reset and synced.');

    const migrationOrder = [
      models.Cohort,
      models.User,
      models.Lesson,
      models.Submission,
      models.Message,
      models.Attendance,
      models.Announcement,
      models.Notification,
      models.ProgramReport,
      models.ProgramModuleTemplate,
      models.ProgramAcademicResult,
      models.ProgramAcademicModule,
      models.ProgramAttachment,
      models.ProgramFriendlyWeek,
      models.ProgramMentorship,
      models.ProgramAssistance,
      models.ProgramSupportRequest
    ];

    const sqliteTablesRaw = await sqliteDb.query(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
      { type: QueryTypes.SELECT }
    );
    const sqliteTableSet = new Set(sqliteTablesRaw.map((t) => t.name));

    const summary = {};
    const pendingMentorUpdates = [];

    for (const Model of migrationOrder) {
      const tableName = String(Model.getTableName());
      if (!sqliteTableSet.has(tableName)) {
        summary[tableName] = { source: 0, migrated: 0, note: 'missing in sqlite' };
        continue;
      }

      const rawRows = await sqliteDb.query(`SELECT * FROM "${tableName}"`, {
        type: QueryTypes.SELECT
      });

      if (rawRows.length === 0) {
        summary[tableName] = { source: 0, target: await Model.count() };
        continue;
      }

      const mappedRows = rawRows.map((row) => mapSqliteRow(Model, row));

      if (Model === models.User) {
        for (const u of mappedRows) {
          if (u.assignedMentorId) {
            pendingMentorUpdates.push({ id: u.id, assignedMentorId: u.assignedMentorId });
            u.assignedMentorId = null;
          }
        }
      }

      await Model.bulkCreate(mappedRows, {
        ignoreDuplicates: true,
        validate: false
      });

      if (Model === models.User && pendingMentorUpdates.length > 0) {
        for (const item of pendingMentorUpdates) {
          await Model.update(
            { assignedMentorId: item.assignedMentorId },
            { where: { id: item.id } }
          );
        }
      }

      summary[tableName] = {
        source: rawRows.length,
        target: await Model.count()
      };
    }

    // Sync Cohort auto-increment sequence in PostgreSQL
    const cohortTable = String(models.Cohort.getTableName());
    await sequelize.query(
      `SELECT setval(pg_get_serial_sequence('"${cohortTable}"', 'id'), COALESCE((SELECT MAX(id) FROM "${cohortTable}"), 1), true);`
    );

    console.log('--- NEON MIGRATION SUMMARY ---');
    console.log(JSON.stringify(summary, null, 2));
  } catch (error) {
    console.error('Migration failed:', error);
    process.exitCode = 1;
  } finally {
    await sqliteDb.close().catch(() => {});
    await sequelize.close().catch(() => {});
  }
};

migrateData();
