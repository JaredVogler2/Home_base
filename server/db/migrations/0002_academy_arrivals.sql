CREATE TABLE "homebase"."academy_arrivals" (
	"household_id" uuid NOT NULL,
	"player_id" text NOT NULL,
	"picture" text NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "academy_arrivals_household_id_player_id_pk" PRIMARY KEY("household_id","player_id")
);
--> statement-breakpoint
ALTER TABLE "homebase"."academy_arrivals" ADD CONSTRAINT "academy_arrivals_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "homebase"."households"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- The same three things every household table has in 0001_security: row-level security, a policy that keeps one
-- family's rows from another, and what the app may do with them.
ALTER TABLE "homebase"."academy_arrivals" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "household_isolation" ON "homebase"."academy_arrivals" FOR ALL TO homebase_app
  USING ("household_id" = nullif(current_setting('app.household_id', true), '')::uuid)
  WITH CHECK ("household_id" = nullif(current_setting('app.household_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON "homebase"."academy_arrivals" TO homebase_app;
