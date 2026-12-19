CREATE TABLE `analytics_settings` (
	`org_id` text PRIMARY KEY NOT NULL,
	`script_url` text NOT NULL,
	`updated_by` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
