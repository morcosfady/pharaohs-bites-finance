
-- ============================================================================
-- 0090_kromb_price.sql : Stuffed Cabbage (Kromb) priced the same as Grape Leaves (owner, 2026-12-10)
-- Classic $40 -> $45, with plant-based beef $55 -> $60. Costs unchanged ($15 / $21).
-- Mirrors assets/js/data.js on the customer website. Already applied to the live database.
-- ============================================================================
update products set selling_price = 45.00 where slug = 'kromb';
update products set selling_price = 60.00 where slug = 'kromb-stuffed';
