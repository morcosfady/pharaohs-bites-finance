-- ============================================================================
-- 0089_wara2_3enab_kromb.sql : add Grape Leaves (Wara2 3enab) and Stuffed Cabbage (Kromb) trays (owner, 2026-12-10)
-- Mirrors assets/js/data.js on the customer website. Already applied to the live database.
-- Each comes plain (rice & herbs) or with plant-based ground beef; 2 kg tray, feeds 8 to 10.
-- Owner costs (whole tray incl. rice): grape leaves $18, cabbage $15, plant-based beef adds $6.
-- Prices: grape leaves $45 / $60, cabbage $40 / $55. Taxable like the other trays.
-- vegan left false until the owner confirms no butter/ghee/broth is used.
-- ============================================================================

insert into products (slug, name, name_ar, category_id, description, image_url, selling_price, tax_status, ingredient_cost, other_direct_cost)
select v.slug, v.name, v.name_ar, c.id, v.description, v.image_url, v.price, 'taxable', v.cost, 0
from (values
  ('wara2-3enab', 'Grape Leaves Tray (Wara2 3enab)', 'ورق عنب',
   'Tender vine leaves hand-rolled around Egyptian rice, fresh herbs and tomato, slow-simmered and finished with lemon. A full 2 kg tray, feeds 8 to 10.',
   'https://morcosfady.github.io/pharaohs-bites/assets/img/menu-real/wara2-3enab.webp', 45.00, 18.00),
  ('wara2-3enab-stuffed', 'Grape Leaves Tray with Plant-Based Beef', 'ورق عنب باللحمة',
   'Hand-rolled vine leaves filled with Egyptian rice, herbs and seasoned plant-based ground beef. A full 2 kg tray, feeds 8 to 10.',
   'https://morcosfady.github.io/pharaohs-bites/assets/img/menu-real/wara2-3enab.webp', 60.00, 24.00),
  ('kromb', 'Stuffed Cabbage Tray (Kromb)', 'محشي كرنب',
   'Soft cabbage leaves rolled around herbed Egyptian rice and simmered in a light tomato broth. A full 2 kg tray, feeds 8 to 10.',
   'https://morcosfady.github.io/pharaohs-bites/assets/img/menu-real/kromb.webp', 40.00, 15.00),
  ('kromb-stuffed', 'Stuffed Cabbage Tray with Plant-Based Beef', 'محشي كرنب باللحمة',
   'Cabbage rolls filled with herbed Egyptian rice and seasoned plant-based ground beef, simmered in tomato broth. A full 2 kg tray, feeds 8 to 10.',
   'https://morcosfady.github.io/pharaohs-bites/assets/img/menu-real/kromb.webp', 55.00, 21.00)
) as v(slug, name, name_ar, description, image_url, price, cost)
join product_categories c on c.name = 'Feteer & Trays'
on conflict (slug) do update set name = excluded.name, name_ar = excluded.name_ar, description = excluded.description,
  image_url = excluded.image_url, selling_price = excluded.selling_price, ingredient_cost = excluded.ingredient_cost,
  tax_status = excluded.tax_status, is_active = true, deleted_at = null;
