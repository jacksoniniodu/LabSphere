CREATE TABLE `demo_workspaces` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`desk` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `demo_expiry` ON `demo_workspaces` (`expires_at`);