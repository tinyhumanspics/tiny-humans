-- Owner, Dec 15: each bundle's looks say Cozy Wrap is the signature pose and that the family picks ONE prop per look after
-- it (Our Little Story one, Our Family Story two), so nobody expects five props. English and Spanish. Each row changes
-- only while it still says exactly what it said on Dec 15 (an edit made in /admin -> Pricing since is kept). No row is
-- removed. Safe to run twice.
UPDATE "bundles" SET "description" = E'1 look\nCozy Wrap: our signature pose, baby swaddled and sleeping on your choice of backdrop.', "updated_at" = now()
WHERE "id" = 'little-moments' AND "description" = E'1 look\nCozy Wrap: baby swaddled and sleeping on your choice of backdrop.';
--> statement-breakpoint
UPDATE "bundle_translations" SET "description" = E'1 estilo\nArropadito: nuestra pose estrella, bebé envuelto y dormidito sobre el fondo que tú elijas.', "updated_at" = now()
WHERE "bundle_id" = 'little-moments' AND "locale" = 'es' AND "description" = E'1 estilo\nArropadito: bebé envuelto y dormidito sobre el fondo que tú elijas.';
--> statement-breakpoint
UPDATE "bundles" SET "description" = E'2 looks\nCozy Wrap: our signature pose, swaddled and sleeping on your first backdrop.\nLook 2, pick one prop: Little Nest (basket), Swing Time (swing) or Dreamland (tiny bed).', "updated_at" = now()
WHERE "id" = 'our-little-story' AND "description" = E'2 looks \nCozy Wrap: swaddled and sleeping on your first backdrop.\nLittle Nest/Swing Time: a second backdrop with a prop, like a basket, tiny bed or a swing';
--> statement-breakpoint
UPDATE "bundle_translations" SET "description" = E'2 estilos\nArropadito: nuestra pose estrella, envuelto y dormidito sobre tu primer fondo.\nEstilo 2, elige un accesorio: Nidito (canastita), Columpio Mágico (columpio) o Dulces Sueños (camita).', "updated_at" = now()
WHERE "bundle_id" = 'our-little-story' AND "locale" = 'es' AND "description" = E'2 estilos \nArropadito: envuelto y dormidito sobre tu primer fondo.\nNidito/Columpio Magico: un segundo fondo con un accesorio, como una canastita, una camita o un columpio';
--> statement-breakpoint
UPDATE "bundles" SET "description" = E'3 looks plus the whole family\nCozy Wrap: our signature pose, swaddled and sleeping on your first backdrop.\nLooks 2 and 3, pick two props: Little Nest (basket), Swing Time (swing), Dreamland (tiny bed).\nFamily Hug: baby with mom or dad, with siblings, and all together.', "updated_at" = now()
WHERE "id" = 'forever-little' AND "description" = E'3 looks plus the whole family\nCozy Wrap, Little Nest, Swing Time and Dreamland, a third backdrop styled with props.\nFamily Hug: baby with mom or dad, with siblings, and all together.';
--> statement-breakpoint
UPDATE "bundle_translations" SET "description" = E'3 estilos + toda la familia\nArropadito: nuestra pose estrella, envuelto y dormidito sobre tu primer fondo.\nEstilos 2 y 3, elige dos accesorios: Nidito (canastita), Columpio Mágico (columpio), Dulces Sueños (camita).\nAbrazo en Familia: tu bebé con mamá o papá, con sus hermanitos y todos juntos.', "updated_at" = now()
WHERE "bundle_id" = 'forever-little' AND "locale" = 'es' AND "description" = E'3 estilos + toda la familia\nArropadito, Nidito, Columpio Magico y Dulces Sueños, un tercer fondo decorado con accesorios.\nAbrazo en Familia: tu bebé con mamá o papá, con sus hermanitos y todos juntos.';
