import { scrypt, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';
import assets from './assets.js';

const catalog = JSON.parse(Buffer.from(assets['/assets/catalog.json'].data, 'base64').toString('utf8'));
const productsById = new Map(catalog.map(product => [product.id, product]));
const cookieName = '__Host-grocery_session';
const sessionSeconds = 7 * 24 * 60 * 60;
const stockLimit = 999;
const cookieAttributes = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const credentials = { N: 32768, r: 8, p: 3, maxmem: 40 * 1024 * 1024 };
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin'
};

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(body, status = 200, cookie) {
  const headers = { ...securityHeaders, 'Cache-Control': 'no-store' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return Response.json(body, { status, headers });
}

async function readInput(request) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    throw new RequestError(403, 'Open the store directly and try again.');
  }
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json' || !request.body) {
    throw new RequestError(400, 'Invalid request.');
  }
  const reader = request.body.getReader();
  const bytes = new Uint8Array(8192);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (length + value.length > bytes.length) {
      await reader.cancel();
      throw new RequestError(413, 'Request too large.');
    }
    bytes.set(value, length);
    length += value.length;
  }
  try {
    const input = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)));
    if (input && typeof input === 'object' && !Array.isArray(input)) return input;
  } catch { /* Return the same error for malformed JSON and non-object input. */ }
  throw new RequestError(400, 'Invalid request.');
}

function randomToken(size) {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(size))).toString('hex');
}

async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Buffer.from(hash).toString('hex');
}

function passwordHash(password, salt) {
  return new Promise((resolve, reject) => {
    scrypt(password, Buffer.from(salt, 'hex'), 32, credentials, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

async function requestSession(request) {
  const raw = request.headers.get('Cookie')?.split(';').find(part => part.trim().startsWith(cookieName + '='));
  const token = raw?.trim().slice(cookieName.length + 1);
  return /^[a-f0-9]{64}$/.test(token ?? '') ? digest(token) : null;
}

async function currentAccount(request, db) {
  const session = await requestSession(request);
  if (!session) return null;
  return db.prepare(
    'SELECT a.id, a.username FROM shopper_sessions s JOIN shopper_accounts a ON a.id = s.shopper_id WHERE s.token_hash = ? AND s.expires_at > ?'
  ).bind(session, Date.now()).first();
}

function limitBucket(db, bucket, expires, now) {
  return db.prepare(`
    INSERT INTO shopper_auth_limits (bucket, hits, expires_at) VALUES (?, 1, ?)
    ON CONFLICT (bucket) DO UPDATE SET
      hits = CASE WHEN shopper_auth_limits.expires_at <= ? THEN 1 ELSE MIN(shopper_auth_limits.hits + 1, 1000) END,
      expires_at = CASE WHEN shopper_auth_limits.expires_at <= ? THEN excluded.expires_at ELSE shopper_auth_limits.expires_at END
    RETURNING hits
  `).bind(bucket, expires, now, now);
}

async function checkAuthLimit(request, db, username, signup) {
  const now = Date.now();
  const address = await digest(request.headers.get('CF-Connecting-IP') || 'unknown');
  const limits = signup ? [8] : [30, 12];
  const buckets = [limitBucket(db, (signup ? 'signup:' : 'login:') + address, now + 15 * 60_000, now)];
  if (!signup) buckets.push(limitBucket(db, 'username:' + await digest(username), now + 5 * 60_000, now));
  const results = await db.batch([
    db.prepare('DELETE FROM shopper_auth_limits WHERE expires_at <= ?').bind(now),
    ...buckets
  ]);
  if (limits.some((limit, index) => results[index + 1].results[0].hits > limit)) {
    throw new RequestError(429, 'Too many attempts. Please wait a few minutes and try again.');
  }
}

async function signIn(request, db, input, signup) {
  const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
  const password = input.password;
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) {
    throw new RequestError(400, 'Use a username of 3 to 24 letters, numbers, dots, underscores, or hyphens. Start with a letter or number.');
  }
  if (typeof password !== 'string' || !password.length || [...password].length > 128) {
    throw new RequestError(400, 'Enter a password of up to 128 characters.');
  }
  if (signup && [...password].length < 15) {
    throw new RequestError(400, 'Use a password with at least 15 characters.');
  }

  await checkAuthLimit(request, db, username, signup);

  let account;
  if (signup) {
    const id = crypto.randomUUID();
    const salt = randomToken(16);
    const hash = await passwordHash(password, salt);
    const created = await db.prepare(`
      INSERT INTO shopper_accounts (id, username, password_salt, password_hash) VALUES (?, ?, ?, ?)
      ON CONFLICT (username) DO NOTHING
    `).bind(id, username, salt, hash.toString('hex')).run();
    if (created.meta.changes !== 1) throw new RequestError(409, 'That username is taken. Choose another or log in.');
    account = { id, username };
  } else {
    const record = await db.prepare('SELECT id, username, password_salt, password_hash FROM shopper_accounts WHERE username = ?')
      .bind(username).first();
    const hash = await passwordHash(password, record?.password_salt ?? '00000000000000000000000000000000');
    const expected = Buffer.from(record?.password_hash ?? '00'.repeat(32), 'hex');
    if (!timingSafeEqual(hash, expected) || !record) {
      throw new RequestError(401, 'Username or password is incorrect.');
    }
    account = { id: record.id, username: record.username };
  }

  if (input.guestBasket !== undefined) {
    await updateStore(db, account, 'import-basket', { basket: input.guestBasket });
  }

  const token = randomToken(32);
  const now = Date.now();
  const previous = await requestSession(request);
  const statements = [
    db.prepare('DELETE FROM shopper_sessions WHERE expires_at <= ?').bind(now),
    db.prepare('INSERT INTO shopper_sessions (token_hash, shopper_id, expires_at) VALUES (?, ?, ?)')
      .bind(await digest(token), account.id, now + sessionSeconds * 1000)
  ];
  if (previous) statements.push(db.prepare('DELETE FROM shopper_sessions WHERE token_hash = ?').bind(previous));
  await db.batch(statements);
  return json({ account }, signup ? 201 : 200, `${cookieName}=${token}; ${cookieAttributes}; Max-Age=${sessionSeconds}`);
}

function readShopperState(db, id) {
  return db.prepare('SELECT basket, stock, revision FROM shopper_accounts WHERE id = ?').bind(id);
}

async function shopSnapshot(db, account) {
  if (!account) return { account, products: catalog, basket: {}, orders: [] };
  const [shopper, history] = await db.batch([
    readShopperState(db, account.id),
    db.prepare('SELECT id, created_at AS createdAt, total, items FROM shopper_orders WHERE shopper_id = ? ORDER BY created_at DESC, id DESC').bind(account.id)
  ]);
  const current = shopper.results[0];
  if (!current) throw new RequestError(401, 'Please log in to continue.');
  const stock = JSON.parse(current.stock);
  return {
    account,
    products: catalog.map(product => ({ ...product, stock: stock[product.id] ?? product.stock })),
    basket: JSON.parse(current.basket),
    orders: history.results.map(order => ({ ...order, items: JSON.parse(order.items) }))
  };
}

function productChange(input) {
  const product = productsById.get(input.id);
  if (!product || ![-1, 1].includes(input.delta)) throw new RequestError(400, 'Invalid product or quantity.');
  return product;
}

function checkoutItems(input, basket, stock) {
  if (!Array.isArray(input.lines) || !input.lines.length || input.lines.length !== Object.keys(basket).length ||
      new Set(input.lines.map(line => line?.id)).size !== input.lines.length) {
    throw new RequestError(409, 'Your basket changed. Review it and try again.');
  }
  return input.lines.map(line => {
    const product = productsById.get(line?.id);
    if (!product || !Number.isInteger(line.quantity) || line.quantity < 1 || basket[product.id] !== line.quantity) {
      throw new RequestError(409, 'Your basket changed. Review it and try again.');
    }
    if (line.quantity > (stock[product.id] ?? product.stock)) {
      throw new RequestError(409, 'Some items have limited stock. Review your basket and try again.');
    }
    return { id: product.id, quantity: line.quantity, name: product.name, price: product.price };
  });
}

async function updateStore(db, account, action, input) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const current = await readShopperState(db, account.id).first();
    if (!current) throw new RequestError(401, 'Please log in to continue.');
    let basket = JSON.parse(current.basket);
    const stock = JSON.parse(current.stock);
    let order;

    if (action === 'basket') {
      const product = productChange(input);
      const quantity = (basket[product.id] ?? 0) + input.delta;
      if (input.delta > 0 && quantity > (stock[product.id] ?? product.stock)) {
        throw new RequestError(409, 'There is no more stock for this product.');
      }
      if (quantity > 0) basket[product.id] = quantity;
      else delete basket[product.id];
    } else if (action === 'stock') {
      const product = productChange(input);
      stock[product.id] = Math.max(0, Math.min(stockLimit, (stock[product.id] ?? product.stock) + input.delta));
    } else if (action === 'import-basket') {
      if (!input.basket || typeof input.basket !== 'object' || Array.isArray(input.basket)) {
        throw new RequestError(400, 'Invalid guest basket.');
      }
      for (const product of catalog) {
        const quantity = input.basket[product.id];
        if (!Number.isInteger(quantity) || quantity < 1) continue;
        const available = Math.min(quantity, stock[product.id] ?? product.stock);
        if (available > (basket[product.id] ?? 0)) basket[product.id] = available;
      }
    } else {
      const items = checkoutItems(input, basket, stock);
      order = {
        id: randomToken(8).toUpperCase(),
        createdAt: new Date().toISOString(),
        items,
        total: items.reduce((sum, item) => sum + item.quantity * item.price, 0)
      };
      for (const item of items) stock[item.id] = (stock[item.id] ?? productsById.get(item.id).stock) - item.quantity;
      basket = {};
    }

    const update = db.prepare(`
      UPDATE shopper_accounts SET basket = ?, stock = ?, revision = revision + 1
      WHERE id = ? AND revision = ?
    `).bind(JSON.stringify(basket), JSON.stringify(stock), account.id, current.revision);
    const statements = [];
    if (order) {
      statements.push(db.prepare(`
        INSERT INTO shopper_orders (id, shopper_id, created_at, total, items)
        SELECT ?, id, ?, ?, ? FROM shopper_accounts WHERE id = ? AND revision = ?
      `).bind(order.id, order.createdAt, order.total, JSON.stringify(order.items), account.id, current.revision));
    }
    const results = await db.batch([...statements, update]);
    if (results.at(-1).meta.changes === 1) return order?.id;
  }
  throw new RequestError(409, 'Your store changed in another tab. Review it and try again.');
}

async function handleApi(request, env, path) {
  const db = env.DB;
  if (path === '/api/shop' && request.method === 'GET') {
    return json(await shopSnapshot(db, await currentAccount(request, db)));
  }
  if (request.method !== 'POST') return json({ message: 'Page not found.' }, 404);
  const input = await readInput(request);
  if (path === '/api/account/signup' || path === '/api/account/login') {
    return signIn(request, db, input, path.endsWith('/signup'));
  }
  const account = await currentAccount(request, db);
  if (!account) throw new RequestError(401, 'Please log in to continue.');
  if (account.id !== input.accountId) throw new RequestError(409, 'The active account changed. Reload the store and try again.');
  if (path === '/api/account/logout') {
    await db.prepare('DELETE FROM shopper_sessions WHERE token_hash = ?').bind(await requestSession(request)).run();
    return json({}, 200, `${cookieName}=; ${cookieAttributes}; Max-Age=0`);
  }
  const action = path.slice('/api/shop/'.length);
  if (!path.startsWith('/api/shop/') || !['basket', 'stock', 'checkout'].includes(action)) {
    return json({ message: 'Page not found.' }, 404);
  }
  const placedOrderId = await updateStore(db, account, action, input);
  return json({ ...await shopSnapshot(db, account), placedOrderId });
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) {
      try {
        return await handleApi(request, env, path);
      } catch (error) {
        if (error instanceof RequestError) return json({ message: error.message }, error.status);
        console.error('Grocery request failed:', error.name, error.message);
        return json({ message: 'The store is temporarily unavailable. Please try again.' }, 500);
      }
    }

    const asset = assets[path];
    if (!asset || !['GET', 'HEAD'].includes(request.method)) {
      return new Response('Page not found.', { status: 404, headers: securityHeaders });
    }
    const headers = {
      ...securityHeaders,
      'Content-Type': asset.type,
      'ETag': asset.etag,
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=3600, must-revalidate' : 'no-cache'
    };
    if (request.headers.get('If-None-Match') === asset.etag) return new Response(null, { status: 304, headers });
    return new Response(request.method === 'HEAD' ? null : Buffer.from(asset.data, 'base64'), { headers });
  }
};
