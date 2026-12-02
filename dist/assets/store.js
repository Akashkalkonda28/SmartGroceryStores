'use strict';

const icons = {
  brand: '<path d="M3 11h18l-2 10H5L3 11Zm5 0C7 6 5 5 2 4c5-1 9 1 10 7 1-6 5-8 10-7-3 1-5 2-6 7m-4-4V2m-4 13 1 3m7-3-1 3"/>',
  user: '<circle cx="12" cy="8" r="3.5"/><path d="M4.5 21v-2a4.5 4.5 0 0 1 4.5-4.5h6a4.5 4.5 0 0 1 4.5 4.5v2"/>',
  basket: '<path d="M3 10h18l-2 10H5L3 10Zm4 0 5-6 5 6m-7 4v2m4-2v2"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.8"/><path d="m15 15 4.5 4.5"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  sprout: '<path d="M12 21v-9m0 3C4 15 3 9 4 6c5 0 8 2 8 9Zm0-3c0-6 4-9 9-9 0 5-3 9-9 9Z"/>',
  grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
  fruit: '<path d="M12 7c2-2 6-2 8 2 2 4-1 11-4 11-2 0-2-1-4-1s-2 1-4 1c-3 0-6-7-4-11 2-4 6-4 8-2Zm0 0c0-3 2-5 5-5"/>',
  carrot: '<path d="M14 7c-3-3-5-1-8 5l-3 8 8-3c6-3 8-5 5-8m0 0 4-5m-3 4 4 1m-6-2-1-4M7 11l3 3m1-7 3 3"/>',
  milk: '<path d="M7 3h8l4 5v13H5V8l2-5Zm-2 5h14m-7 0v13m0-13 3-5"/>',
  pantry: '<path d="M7 3h10v4H7V3Zm0 4-2 3v10h14V10l-2-3M5 13h14m-14 4h14"/>',
  snack: '<path d="M20 12a4 4 0 0 1-4-4 4 4 0 0 1-4-4 8 8 0 1 0 8 8Zm-10 1h.01m4 3h.01M8 9h.01"/>',
  tag: '<path d="M3 5v6l9 9 8-8-9-9H5a2 2 0 0 0-2 2Zm4 2h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  sparkle: '<path d="M12 3c0 5 3 9 8 9-5 0-8 4-8 9 0-5-3-9-8-9 5 0 8-4 8-9Z"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6"/>',
  box: '<path d="M3 7h18v13H3V7Zm0 0 3-3h12l3 3m-11 4h4"/>'
};
const categoryIcons = { All: 'grid', Fruits: 'fruit', Vegetables: 'carrot', 'Dairy & eggs': 'milk', Pantry: 'pantry', Snacks: 'snack', Deals: 'tag' };
const colors = [
  '#f3e5b1', '#eed5ce', '#e6d9ea', '#dae5cd', '#dbe5c9', '#efe3c7',
  '#eed5bc', '#f0e5bd', '#ead5c7', '#efd5b4', '#e4d8e9', '#e8dcea',
  '#f2ccd4', '#f2d7c6', '#dce4d1', '#e5d6e9', '#dceadd', '#dce8ed',
  '#eacbc1', '#f2e7d3', '#e7dbef', '#f0e0de', '#f1d7c6', '#dce5d3',
  '#e3d6e7', '#f3e5b9', '#dbe6ed', '#efdadb', '#efe5d1', '#e6d9eb'
];
const $ = id => document.getElementById(id);
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const safe = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const money = value => currency.format(value);
const productById = id => state.products.find(product => product.id === id);
const lowLimit = 5;
const stockLimit = 999;
const mode = document.body.dataset.storeApi;
const accountStore = document.body.hasAttribute('data-store-accounts');
const storageKey = mode && !accountStore ? 'smart-grocery-course' : 'smart-grocery-demo';
const authEventKey = 'smart-grocery-account-change';

function readStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function writeStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); }
  catch { announce('Browser storage is unavailable. Changes last until you close this page.'); }
}

let demo = readStorage(`${storageKey}-store`, null);
let demoCatalogRequest;
let cart = readStorage(`${storageKey}-basket`, {});
let category = 'All';
let page = 'shop';
let placing = false;
let hasLoaded = false;
let basketError = '';
let noticeTimer;
let state = { products: [], orders: [] };
let account;
let pendingWrites = Promise.resolve();

function announce(message) {
  $('notice').textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { $('notice').textContent = ''; }, 4000);
}

function getDemoState() {
  demo = readStorage(`${storageKey}-store`, demo);
  return demo;
}

function saveDemoState(next) {
  demo = next;
  writeStorage(`${storageKey}-store`, demo);
  return demo;
}

async function loadDemoCatalog() {
  const response = await fetch('/assets/catalog.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error('The grocery catalog could not be loaded.');
  return response.json();
}

function mergeDemoCatalog(current, catalog) {
  if (!current) return saveDemoState({ products: catalog, orders: [] });
  const existingIds = new Set(current.products.map(product => product.id));
  const additions = catalog.filter(product => !existingIds.has(product.id));
  if (!additions.length) return current;
  return saveDemoState({ ...current, products: [...current.products, ...additions] });
}

async function storeRequest(path = '', payload) {
  if (mode) {
    return requestJson(mode + path, payload);
  }

  let catalog;
  try {
    catalog = await (demoCatalogRequest ??= loadDemoCatalog());
  } catch (error) {
    demoCatalogRequest = undefined;
    if (!getDemoState()) throw error;
  }

  const request = () => {
    const saved = getDemoState();
    const current = catalog ? mergeDemoCatalog(saved, catalog) : saved;
    return path ? updateDemoStore(current, path, payload) : current;
  };
  if (navigator.locks) {
    return navigator.locks.request(`${storageKey}-write`, request);
  }
  return request();
}

async function requestJson(url, payload) {
  const response = await fetch(url, payload === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'The store could not complete your request.');
  return result;
}

function showStore(result) {
  state = result;
  if (!accountStore) return;
  account = result.account;
  cart = account ? result.basket : readStorage(`${storageKey}-basket`, {});
  $('accountLogin').hidden = Boolean(account);
  $('accountLogout').hidden = !account;
  $('accountLogout').title = account ? `Log out of ${account.username}` : '';
  $('inventoryTitle').textContent = account ? 'Your demo inventory' : 'Inventory';
}

function writeAccountStore(path, payload) {
  const accountId = account?.id;
  const write = pendingWrites.then(async () => {
    const result = await storeRequest(path, { ...payload, accountId });
    showStore(result);
    return result;
  });
  pendingWrites = write.catch(() => {});
  return write;
}

function updateDemoStore(current, path, payload) {
  if (path === '/stock') {
    const products = current.products.map(product => product.id === payload.id
      ? { ...product, stock: Math.min(stockLimit, Math.max(0, product.stock + payload.delta)) }
      : product);
    return saveDemoState({ ...current, products });
  }

  const items = payload.lines.map(line => {
    const product = current.products.find(entry => entry.id === line.id);
    if (!product || product.stock < line.quantity) throw new Error('Some items have limited stock. Review your basket and try again.');
    return { ...line, name: product.name, price: product.price };
  });
  const quantities = new Map(items.map(item => [item.id, item.quantity]));
  const order = {
    id: crypto.randomUUID().split('-')[0].toUpperCase(), createdAt: new Date().toISOString(), items,
    total: items.reduce((total, item) => total + item.price * item.quantity, 0)
  };
  const next = saveDemoState({
    products: current.products.map(product => ({ ...product, stock: product.stock - (quantities.get(product.id) ?? 0) })),
    orders: [order, ...current.orders]
  });
  return { ...next, placedOrderId: order.id };
}

function route() {
  const hash = location.hash.slice(1);
  page = ['inventory', 'orders'].includes(hash) ? hash : 'shop';
  for (const name of ['shop', 'orders', 'inventory']) {
    $(`${name}Page`).hidden = name !== page;
    const link = $(`${name}Link`);
    link.classList.toggle('active', name === page);
    if (name === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (hash === 'groceries') $('groceries').scrollIntoView();
  else window.scrollTo(0, 0);
  renderPage();
  if (hash === 'basket' && !$('basketDialog').open) $('basketDialog').showModal();
}

function productArt(product, badge = '') {
  return `<div class="product-art" style="--tile:${colors[product.art]}"><img src="/assets/product-${product.art + 1}.webp" alt="" loading="lazy" width="362" height="362">${badge}</div>`;
}

function quantityControl(product, quantity, prefix) {
  if (quantity === 0 && prefix === 'cart') {
    const label = product.stock ? `Add ${product.name} to basket` : `${product.name} is out of stock`;
    return `<button class="add-button" type="button" data-action="cart" data-id="${product.id}" data-delta="1" aria-label="${safe(label)}" ${product.stock ? '' : 'disabled'}>${icon('plus')}</button>`;
  }
  const max = prefix === 'cart' ? product.stock : stockLimit;
  const verb = prefix === 'cart' ? 'basket quantity for' : 'stock for';
  return `<div class="stepper" aria-label="${safe(`${verb} ${product.name}`)}">
    <button type="button" data-action="${prefix}" data-id="${product.id}" data-delta="-1" aria-label="${safe(`Decrease ${verb} ${product.name}`)}" ${quantity ? '' : 'disabled'}>${icon('minus')}</button>
    <output>${quantity}</output>
    <button type="button" data-action="${prefix}" data-id="${product.id}" data-delta="1" aria-label="${safe(`Increase ${verb} ${product.name}`)}" ${quantity >= max ? 'disabled' : ''}>${icon('plus')}</button>
  </div>`;
}

function renderShop() {
  $('categories').innerHTML = Object.keys(categoryIcons).map(name => `<button type="button" class="category" data-cat="${safe(name)}" aria-pressed="${category === name}">${icon(categoryIcons[name])}${name === 'All' ? 'All products' : safe(name)}</button>`).join('');
  const search = $('searchInput').value.trim().toLowerCase();
  const sort = $('sortInput').value;
  const products = state.products.filter(product => {
    const match = category === 'All' || (category === 'Deals' ? product.oldPrice > product.price : product.category === category);
    return match && `${product.name} ${product.category}`.toLowerCase().includes(search);
  });
  if (sort === 'asc') products.sort((a, b) => a.price - b.price);
  if (sort === 'desc') products.sort((a, b) => b.price - a.price);
  if (sort === 'name') products.sort((a, b) => a.name.localeCompare(b.name));
  $('productCount').textContent = hasLoaded ? `${products.length} ${products.length === 1 ? 'product' : 'products'}` : 'Loading groceries…';
  const cards = products.map(product => {
    const discount = Math.round((product.oldPrice - product.price) / product.oldPrice * 100);
    let badge = '';
    if (product.stock === 0) badge = '<span class="badge neutral">Out of stock</span>';
    else if (discount > 0) badge = `<span class="badge">${discount}% off</span>`;
    return `<article class="product-card">${productArt(product, badge)}<div class="product-info">
      <h3>${safe(product.name)}</h3><p>${safe(product.unit)}</p>
      <div class="product-bottom"><span><span class="price">${money(product.price)}</span>${discount > 0 ? `<s class="old-price">${money(product.oldPrice)}</s>` : ''}</span>
      ${quantityControl(product, cart[product.id] ?? 0, 'cart')}</div></div></article>`;
  });
  $('products').innerHTML = cards.join('') || (hasLoaded ? '<p class="empty"><strong>No groceries found</strong>Try another search or category.</p>' : '');
}

function renderInventory() {
  const lowStock = state.products.filter(product => product.stock <= lowLimit);
  const totalUnits = state.products.reduce((sum, product) => sum + product.stock, 0);
  $('inventoryStats').innerHTML = `<div><p>Products</p><strong>${state.products.length}</strong></div><div><p>Units in stock</p><strong>${totalUnits}</strong></div><div><p>Low stock</p><strong>${lowStock.length}</strong></div>`;
  const products = $('lowStockOnly').checked ? lowStock : state.products;
  $('inventoryList').innerHTML = products.map(product => `<div class="inventory-row">
    <div><strong>${safe(product.name)}</strong><small>${safe(product.category)} · ${safe(product.unit)}</small></div>
    ${product.stock <= lowLimit ? `<span class="badge ${product.stock ? 'low' : 'neutral'}">${product.stock ? 'Low stock' : 'Out of stock'}</span>` : '<span></span>'}
    ${accountStore && !account ? `<span>${product.stock} in stock</span>` : quantityControl(product, product.stock, 'stock')}
  </div>`).join('') || '<p class="empty">No products to display.</p>';
}

function renderOrders() {
  const guest = accountStore && !account;
  const orders = guest ? demo?.orders ?? [] : state.orders;
  const prompt = guest ? `<div class="empty account-prompt"><strong>Log in to view your account orders</strong>
    ${orders.length ? '<p>Previous guest demo orders from this browser appear below.</p>' : ''}
    <a class="primary-button" href="/login?next=orders" target="_top">Log in</a></div>` : '';
  const history = orders.map(order => `<article class="order-card"><div class="order-heading"><div>
    <h2>Order #${safe(order.id)}</h2><p>${safe(new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))} · Pay at pickup</p>
    </div><strong>${money(order.total)}</strong></div><ul>${order.items.map(item => `<li>${item.quantity} × ${safe(item.name)} · ${money(item.price * item.quantity)}</li>`).join('')}</ul></article>`).join('');
  $('orderList').innerHTML = prompt + (history || (guest ? '' : '<div class="empty"><strong>No orders yet</strong>Place an order to see it here.</div>'));
}

function getCartProducts() {
  return state.products.filter(product => cart[product.id] > 0);
}

function renderBasket() {
  const products = getCartProducts();
  $('basketCount').textContent = products.reduce((count, product) => count + cart[product.id], 0);
  if (!products.length) {
    $('basketBody').innerHTML = '<div class="empty"><strong>Your basket is empty</strong>Add groceries from the market to get started.</div>';
    $('basketFooter').innerHTML = '';
    return;
  }
  const recommendation = products.map(product => productById(product.pair)).find(product => product && product.stock && !cart[product.id]);
  const suggested = recommendation ? `<aside class="suggestion"><h3>${icon('sparkle')} Smart suggestion</h3><div>
    <div><strong>${safe(recommendation.name)}</strong><p>Pairs with an item in your basket · ${money(recommendation.price)}</p></div>
    ${quantityControl(recommendation, 0, 'cart')}</div></aside>` : '';
  $('basketBody').innerHTML = products.map(product => `<div class="basket-line">${productArt(product)}<div><strong>${safe(product.name)}</strong>
    <p>${money(product.price)} · ${safe(product.unit)}</p></div>${quantityControl(product, cart[product.id], 'cart')}</div>`).join('') + suggested;
  const total = products.reduce((sum, product) => sum + product.price * cart[product.id], 0);
  const exceeded = products.some(product => cart[product.id] > product.stock);
  const error = basketError || (exceeded ? 'Stock changed. Reduce any unavailable quantities before placing your order.' : '');
  const checkoutControl = accountStore && !account
    ? '<a class="primary-button" href="/login?next=basket" target="_top">Log in to place order</a>'
    : `<button type="button" id="placeOrder" data-action="order" class="primary-button" ${exceeded || placing ? 'disabled' : ''}>${placing ? 'Placing order…' : 'Place order'}</button>`;
  $('basketFooter').innerHTML = `<div class="basket-summary"><div><span>Order total</span><strong>${money(total)}</strong></div><small>Demo checkout · Pay at pickup</small></div>
    ${error ? `<p class="basket-error" role="alert">${safe(error)}</p>` : ''}
    ${checkoutControl}`;
}

function renderPage() {
  if (page === 'shop') renderShop();
  if (page === 'orders') renderOrders();
  if (page === 'inventory') renderInventory();
  renderBasket();
}

function focusReplacement(button, action, id, delta, inBasket) {
  if (!button || document.activeElement !== document.body) return;
  const root = inBasket ? $('basketDialog') : $('main');
  const selector = `[data-action="${action}"][data-id="${id}"]`;
  const replacement = root.querySelector(`${selector}[data-delta="${delta}"]:not(:disabled)`) ?? root.querySelector(`${selector}:not(:disabled)`);
  (replacement ?? (inBasket ? $('basketClose') : null))?.focus({ preventScroll: true });
}

async function checkout() {
  if (placing || (accountStore && !account)) return;
  placing = true;
  basketError = '';
  const lines = getCartProducts().map(product => ({ id: product.id, quantity: cart[product.id] }));
  renderBasket();
  try {
    const result = accountStore ? await writeAccountStore('/checkout', { lines }) : await storeRequest('/checkout', { lines });
    if (!accountStore) {
      showStore(result);
      cart = {};
      writeStorage(`${storageKey}-basket`, cart);
    }
    $('basketDialog').close();
    location.hash = 'orders';
    announce(`Order #${result.placedOrderId} placed.`);
  } catch (error) {
    basketError = error.message;
    try { showStore(await storeRequest()); }
    catch { /* Keep the current basket available for retry. */ }
  } finally {
    placing = false;
    renderPage();
    if ($('basketDialog').open) ($('placeOrder')?.disabled ? $('basketClose') : $('placeOrder'))?.focus();
  }
}

for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
$('storeMode').textContent = mode && !accountStore ? 'Local project · Indian rupees' : 'Demo checkout · Indian rupees';
if (accountStore) $('accountLogin').hidden = false;
$('accountLogout').addEventListener('click', async () => {
  const button = $('accountLogout');
  button.disabled = true;
  try {
    await requestJson('/api/account/logout', { accountId: account.id });
    try { localStorage.setItem(authEventKey, crypto.randomUUID()); }
    catch { /* Sign-out also works without local storage. */ }
    location.replace('/');
  } catch (error) {
    button.disabled = false;
    announce(error.message);
    try { showStore(await storeRequest()); renderPage(); }
    catch { /* Keep the error visible when the server cannot be reached. */ }
  }
});
$('searchOpen').addEventListener('click', () => {
  location.hash = 'groceries';
  $('shopPage').hidden = false;
  $('searchInput').focus();
});
$('searchInput').addEventListener('input', renderShop);
$('sortInput').addEventListener('change', renderShop);
$('lowStockOnly').addEventListener('change', renderInventory);
$('basketOpen').addEventListener('click', () => $('basketDialog').showModal());
$('basketClose').addEventListener('click', () => $('basketDialog').close());
$('basketDialog').addEventListener('close', () => {
  if (location.hash === '#basket') history.replaceState(null, '', location.pathname + location.search);
});
$('basketDialog').addEventListener('click', event => {
  if (event.target === $('basketDialog')) $('basketDialog').close();
});
window.addEventListener('hashchange', route);
window.addEventListener('pageshow', event => {
  if (accountStore && event.persisted) location.reload();
});
window.addEventListener('storage', event => {
  if (accountStore && event.key === authEventKey) { location.reload(); return; }
  if (event.key === `${storageKey}-basket` && !account) cart = readStorage(event.key, {});
  else if (!mode && event.key === `${storageKey}-store`) state = getDemoState();
  else return;
  renderPage();
});

document.addEventListener('click', async event => {
  const categoryButton = event.target.closest('[data-cat]');
  if (categoryButton) {
    category = categoryButton.dataset.cat;
    renderShop();
    Array.from($('categories').children).find(button => button.dataset.cat === category)?.focus({ preventScroll: true });
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id: rawId, delta: rawDelta } = button.dataset;
  if (action === 'order') { await checkout(); return; }
  const id = Number(rawId);
  const delta = Number(rawDelta);
  const product = productById(id);
  const inBasket = $('basketDialog').contains(button);
  if (account && ['cart', 'stock'].includes(action)) {
    button.disabled = true;
    try {
      const path = action === 'cart' ? '/basket' : '/stock';
      await writeAccountStore(path, { id, delta });
      basketError = '';
      renderPage();
      focusReplacement(button, action, id, delta, inBasket);
      if (action === 'stock') announce(`${product.name} stock: ${productById(id).stock}`);
      else if (!inBasket) announce(cart[id] ? `${product.name} in basket: ${cart[id]}` : `${product.name} removed from basket.`);
    } catch (error) {
      button.disabled = false;
      announce(error.message);
      try { showStore(await storeRequest()); renderPage(); }
      catch { /* Keep the error visible when the server cannot be reached. */ }
    }
    return;
  }
  if (action === 'cart') {
    const quantity = (cart[id] ?? 0) + delta;
    if (quantity < 0 || (delta > 0 && quantity > product.stock)) return;
    if (quantity) cart[id] = quantity;
    else delete cart[id];
    basketError = '';
    writeStorage(`${storageKey}-basket`, cart);
    renderPage();
    focusReplacement(button, action, id, delta, inBasket);
    if (!inBasket) announce(quantity ? `${product.name} in basket: ${quantity}` : `${product.name} removed from basket.`);
  }
  if (action === 'stock') {
    button.disabled = true;
    try {
      showStore(await storeRequest('/stock', { id, delta }));
      renderPage();
      focusReplacement(button, action, id, delta, false);
      announce(`${product.name} stock: ${productById(id).stock}`);
    } catch (error) {
      button.disabled = false;
      announce(error.message);
    }
  }
});

storeRequest().then(result => {
  showStore(result);
  hasLoaded = true;
  route();
}).catch(error => {
  route();
  $('productCount').textContent = 'The catalog could not be loaded.';
  announce(error.message);
});
