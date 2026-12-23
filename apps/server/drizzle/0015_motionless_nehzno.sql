CREATE TABLE `stock_items` (
	`id` text PRIMARY KEY NOT NULL,
	`vehicle_id` text,
	`name` text NOT NULL,
	`brand` text,
	`part_number` text,
	`unit` text NOT NULL,
	`amount_milli` integer NOT NULL,
	`min_amount_milli` integer,
	`price_cents` integer,
	`place` text,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`vehicle_id`) REFERENCES `vehicles`(`id`) ON UPDATE no action ON DELETE set null
);
