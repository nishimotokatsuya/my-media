CREATE TABLE IF NOT EXISTS article_opens (
  slug TEXT PRIMARY KEY REFERENCES entries(slug) ON DELETE CASCADE,
  web_opens INTEGER NOT NULL DEFAULT 0 CHECK (web_opens >= 0),
  search_opens INTEGER NOT NULL DEFAULT 0 CHECK (search_opens >= 0)
) WITHOUT ROWID;
