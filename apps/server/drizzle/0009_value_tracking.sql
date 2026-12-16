CREATE TABLE `value_estimates` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`date` text NOT NULL,
	`value_cents` integer NOT NULL,
	`source` text,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `value_estimates_vehicle_idx` ON `value_estimates` (`vehicle_id`,`date`);--> statement-breakpoint
ALTER TABLE `vehicles` ADD `purchase_price_cents` integer;--> statement-breakpoint
ALTER TABLE `vehicles` ADD `purchase_date` text;