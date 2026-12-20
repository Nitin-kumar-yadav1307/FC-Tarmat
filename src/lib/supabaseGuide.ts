import migrationSql from '../../supabase/migration_v2.sql?raw';
import schemaSql from '../../supabase/schema.sql?raw';
import getStatusFn from '../../supabase/functions/get-status/index.ts?raw';
import playerActionFn from '../../supabase/functions/player-action/index.ts?raw';

export const SUPABASE_MIGRATION_SQL = migrationSql;
export const SUPABASE_SCHEMA_SQL = schemaSql;
export const SUPABASE_GET_STATUS_FN = getStatusFn;
export const SUPABASE_PLAYER_ACTION_FN = playerActionFn;
