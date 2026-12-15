ALTER TABLE "photos" ALTER COLUMN "album_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ALTER COLUMN "image" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "object_key" text;--> statement-breakpoint
ALTER TABLE "photos" ADD COLUMN "created" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_object_key_unique" UNIQUE("object_key");