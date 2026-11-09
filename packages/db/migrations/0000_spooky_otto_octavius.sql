CREATE TABLE `asset_texts` (
	`asset_id` text PRIMARY KEY NOT NULL,
	`content_key` text NOT NULL,
	`text` text NOT NULL,
	`lang` text,
	`anchors` text NOT NULL,
	`extractor` text NOT NULL,
	`extractor_version` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `assets` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`uri` text NOT NULL,
	`mime` text,
	`content_hash` text,
	`duration_ms` integer,
	`page_count` integer,
	`status` text DEFAULT 'discovered' NOT NULL,
	`error` text,
	`created_at` integer NOT NULL,
	`ready_at` integer
);
--> statement-breakpoint
CREATE INDEX `assets_status_idx` ON `assets` (`status`);--> statement-breakpoint
CREATE INDEX `assets_hash_idx` ON `assets` (`content_hash`);--> statement-breakpoint
CREATE TABLE `builds` (
	`id` text PRIMARY KEY NOT NULL,
	`feed_id` text NOT NULL,
	`mode` text NOT NULL,
	`budget_ms` integer,
	`spec_hash` text NOT NULL,
	`generator` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`error` text,
	`slide_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`ready_at` integer,
	FOREIGN KEY (`feed_id`) REFERENCES `feeds`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `builds_feed_spec_idx` ON `builds` (`feed_id`,`spec_hash`);--> statement-breakpoint
CREATE INDEX `builds_status_idx` ON `builds` (`status`);--> statement-breakpoint
CREATE TABLE `feed_sources` (
	`feed_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`ranges` text NOT NULL,
	PRIMARY KEY(`feed_id`, `ordinal`),
	FOREIGN KEY (`feed_id`) REFERENCES `feeds`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `feed_sources_asset_idx` ON `feed_sources` (`asset_id`);--> statement-breakpoint
CREATE TABLE `feeds` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text DEFAULT 'local' NOT NULL,
	`name` text NOT NULL,
	`default_mode` text NOT NULL,
	`created_at` integer NOT NULL,
	`archived_at` integer
);
--> statement-breakpoint
CREATE INDEX `feeds_owner_idx` ON `feeds` (`owner_id`);--> statement-breakpoint
CREATE TABLE `memory` (
	`feed_id` text NOT NULL,
	`asset_id` text NOT NULL,
	`start` integer NOT NULL,
	`end` integer NOT NULL,
	`unit` text NOT NULL,
	`step` integer DEFAULT 0 NOT NULL,
	`due_at` integer,
	`reps` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`feed_id`, `asset_id`, `start`, `end`),
	FOREIGN KEY (`feed_id`) REFERENCES `feeds`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `progress` (
	`build_id` text NOT NULL,
	`slide_id` text NOT NULL,
	`state` text DEFAULT 'unseen' NOT NULL,
	`position_ms` integer,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`build_id`, `slide_id`),
	FOREIGN KEY (`build_id`) REFERENCES `builds`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`slide_id`) REFERENCES `slides`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `slides` (
	`id` text PRIMARY KEY NOT NULL,
	`build_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`asset_id` text NOT NULL,
	`start` integer NOT NULL,
	`end` integer NOT NULL,
	`unit` text NOT NULL,
	`headline` text NOT NULL,
	`body` text,
	`quote` text,
	`anchors` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	FOREIGN KEY (`build_id`) REFERENCES `builds`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`asset_id`) REFERENCES `assets`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `slides_build_ordinal_idx` ON `slides` (`build_id`,`ordinal`);