CREATE TABLE shopper_accounts (
  id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  basket TEXT NOT NULL DEFAULT '{}',
  stock TEXT NOT NULL DEFAULT '{}',
  revision INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE shopper_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  shopper_id TEXT NOT NULL REFERENCES shopper_accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX shopper_sessions_expiry ON shopper_sessions(expires_at);
--> statement-breakpoint
CREATE TABLE shopper_orders (
  id TEXT PRIMARY KEY NOT NULL,
  shopper_id TEXT NOT NULL REFERENCES shopper_accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  total INTEGER NOT NULL,
  items TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX shopper_orders_history ON shopper_orders(shopper_id, created_at DESC);
--> statement-breakpoint
CREATE TABLE shopper_auth_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  hits INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX shopper_auth_limits_expiry ON shopper_auth_limits(expires_at);
