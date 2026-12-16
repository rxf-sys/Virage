CREATE TABLE `wish_items` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text NOT NULL,
	`name` text NOT NULL,
	`brand` text,
	`category` text DEFAULT 'other' NOT NULL,
	`url` text,
	`price_cents` integer,
	`quantity` integer DEFAULT 1 NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `wish_items_vehicle_idx` ON `wish_items` (`vehicle_id`);--> statement-breakpoint
ALTER TABLE `vehicles` ADD `wishlist_budget_cents` integer;