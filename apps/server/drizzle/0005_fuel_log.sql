CREATE TABLE `fuel_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`date` text NOT NULL,
	`mileage_km` integer NOT NULL,
	`volume_ml` integer NOT NULL,
	`total_cents` integer NOT NULL,
	`full_tank` integer DEFAULT true NOT NULL,
	`station` text,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `fuel_vehicle_idx` ON `fuel_entries` (`vehicle_id`,`mileage_km`);