CREATE TABLE `coding_scans` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`version_id` text,
	`scanned_at` text,
	`mileage_km` integer,
	`original_name` text NOT NULL,
	`text` text NOT NULL,
	`units` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `versions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `coding_scans_vehicle_idx` ON `coding_scans` (`vehicle_id`);--> statement-breakpoint
ALTER TABLE `fault_scans` ADD `readiness` text;--> statement-breakpoint
ALTER TABLE `fault_scans` ADD `freeze_frame` text;--> statement-breakpoint
ALTER TABLE `fault_scans` ADD `monitor_tests` text;