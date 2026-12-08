ALTER TABLE tote_rental_settings
  ADD COLUMN IF NOT EXISTS delivery_zips text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS blackout_dates text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS daily_delivery_limit integer NOT NULL DEFAULT 0 CHECK (daily_delivery_limit >= 0),
  ADD COLUMN IF NOT EXISTS daily_pickup_limit integer NOT NULL DEFAULT 0 CHECK (daily_pickup_limit >= 0);

ALTER TABLE tote_rentals
  ADD COLUMN IF NOT EXISTS confirmation_email_sent_at timestamptz;
