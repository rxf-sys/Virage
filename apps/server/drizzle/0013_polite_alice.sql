CREATE TABLE `fixed_costs` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`interval_months` integer NOT NULL,
	`starts_on` text NOT NULL,
	`ends_on` text,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `fixed_costs_vehicle_idx` ON `fixed_costs` (`vehicle_id`);--> statement-breakpoint
ALTER TABLE `vehicles` ADD `fuel_type` text;--> statement-breakpoint
ALTER TABLE `vehicles` ADD `displacement_ccm` integer;--> statement-breakpoint
ALTER TABLE `vehicles` ADD `co2_g_per_km` integer;