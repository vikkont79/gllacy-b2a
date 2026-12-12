CREATE TABLE `order_files` (
	`order_id` text PRIMARY KEY NOT NULL,
	`pdf_blob` blob NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `orders` ADD `confirmation_url` text;--> statement-breakpoint
ALTER TABLE `orders` ADD `pdf_generated_at` integer;--> statement-breakpoint
ALTER TABLE `orders` ADD `admin_email_sent_at` integer;--> statement-breakpoint
ALTER TABLE `orders` ADD `customer_email_sent_at` integer;--> statement-breakpoint
CREATE UNIQUE INDEX `orders_payment_id_unique` ON `orders` (`payment_id`);