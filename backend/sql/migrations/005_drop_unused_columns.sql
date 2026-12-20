-- 005 Remove dead columns (finding P10)
-- daily_demand, lead_time and safety_stock are never read or written by the backend
-- or the mobile app (verified by grep over the whole repository). They were the
-- stub of a reorder-forecasting feature that was never built.
-- DESTRUCTIVE: any values stored in them are lost. Take a Neon branch/backup first.
ALTER TABLE inventory_items DROP COLUMN IF EXISTS daily_demand;
ALTER TABLE inventory_items DROP COLUMN IF EXISTS lead_time;
ALTER TABLE inventory_items DROP COLUMN IF EXISTS safety_stock;
