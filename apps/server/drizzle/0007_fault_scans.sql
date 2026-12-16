CREATE TABLE `fault_scans` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`action` text NOT NULL,
	`mil_on` integer,
	`stored` text NOT NULL,
	`pending` text NOT NULL,
	`source` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `fault_scans_vehicle_idx` ON `fault_scans` (`vehicle_id`,`created_at`);