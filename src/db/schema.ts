import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const mediaAssets = pgTable('media_assets', {
  id: text('id').primaryKey(),
  mimeType: text('mime_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const siteSettings = pgTable('site_settings', {
  key: text('key').primaryKey(),
  valueJson: text('value_json').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const kingdomSettings = pgTable('kingdom_settings', {
  kingdomId: text('kingdom_id').primaryKey(),
  nameAr: text('name_ar').notNull(),
  nameEn: text('name_en').notNull(),
  taglineAr: text('tagline_ar').notNull().default(''),
  taglineEn: text('tagline_en').notNull().default(''),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminConfigs = pgTable('admin_configs', {
  configId: text('config_id').primaryKey(),
  vaultLockEnabled: boolean('vault_lock_enabled').notNull().default(false),
  vaultPasswordHash: text('vault_password_hash').notNull().default(''),
  managerTitle: text('manager_title').notNull(),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const guilds = pgTable(
  'guilds',
  {
    id: text('id').primaryKey(),
    kingdomId: text('kingdom_id').notNull().default('elite'),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url'),
    memberCount: integer('member_count').notNull().default(0),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_guilds_kingdom_id').on(table.kingdomId)],
);

export const guildMembers = pgTable(
  'guild_members',
  {
    id: text('id').primaryKey(),
    guildId: text('guild_id')
      .notNull()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    rankKey: text('rank_key').notNull(),
    rankTitle: text('rank_title').notNull(),
    rankOrder: integer('rank_order').notNull(),
    balance: bigint('balance', { mode: 'number' }).notNull().default(0),
    isInfinite: boolean('is_infinite').notNull().default(false),
    notes: text('notes').notNull().default(''),
    imageUrl: text('image_url'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_guild_members_guild_order').on(table.guildId, table.rankOrder)],
);

export const royalMembers = pgTable(
  'royal_members',
  {
    id: text('id').primaryKey(),
    kingdomId: text('kingdom_id'),
    rankOrder: integer('rank_order').notNull(),
    rankTitle: text('rank_title').notNull(),
    displayName: text('display_name').notNull(),
    notes: text('notes').notNull().default(''),
    isInfinite: boolean('is_infinite').notNull().default(true),
    imageUrl: text('image_url'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_royal_members_kingdom_order').on(table.kingdomId, table.rankOrder)],
);

export const guildSubAdminCodes = pgTable(
  'guild_sub_admin_codes',
  {
    guildId: text('guild_id')
      .primaryKey()
      .references(() => guilds.id, { onDelete: 'cascade' }),
    kingdomId: text('kingdom_id').notNull(),
    guildName: text('guild_name').notNull(),
    code: text('code').notNull(),
    passcodeHash: text('passcode_hash').notNull().unique(),
    active: boolean('active').notNull().default(true),
    updatedBy: text('updated_by'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('idx_sub_admin_codes_kingdom').on(table.kingdomId)],
);

export const guildsRelations = relations(guilds, ({ many, one }) => ({
  members: many(guildMembers),
  subAdminCode: one(guildSubAdminCodes, {
    fields: [guilds.id],
    references: [guildSubAdminCodes.guildId],
  }),
}));

export const guildMembersRelations = relations(guildMembers, ({ one }) => ({
  guild: one(guilds, {
    fields: [guildMembers.guildId],
    references: [guilds.id],
  }),
}));
