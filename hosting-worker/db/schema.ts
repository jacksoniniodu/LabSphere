import { index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const demoWorkspaces = sqliteTable('demo_workspaces', {
  id: text('id').primaryKey(),
  revision: integer('revision').notNull(),
  expiresAt: integer('expires_at').notNull(),
  desk: text('desk').notNull()
}, table => [index('demo_expiry').on(table.expiresAt)]);
