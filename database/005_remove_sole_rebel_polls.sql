-- The Sole Rebel Polls project has been retired. Remove its HQ registry row
-- so it no longer appears in portfolio, health, or business-detail views.
DELETE FROM sites WHERE slug = 'sole-rebel-polls';
