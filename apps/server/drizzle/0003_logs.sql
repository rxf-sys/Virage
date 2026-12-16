CREATE TABLE `logs` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`version_id` text,
	`title` text NOT NULL,
	`notes` text,
	`format` text NOT NULL,
	`recorded_at` text,
	`source` text,
	`original_name` text NOT NULL,
	`storage_name` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`duration_s` real NOT NULL,
	`sample_count` integer NOT NULL,
	`channels` text NOT NULL,
	`series` text NOT NULL,
	`markers` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`version_id`) REFERENCES `versions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `logs_vehicle_idx` ON `logs` (`vehicle_id`);