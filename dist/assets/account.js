'use strict';

const form = document.getElementById('accountForm');
const username = document.getElementById('username');
const password = document.getElementById('password');
const toggle = document.getElementById('showPassword');
const submit = document.getElementById('submitAccount');
const error = document.getElementById('accountError');
const signup = document.body.dataset.accountMode === 'signup';
const next = new URLSearchParams(location.search).get('next');
const target = next === 'basket' ? '/#basket' : next === 'orders' ? '/#orders' : '/';
const guestBasketKey = 'smart-grocery-demo-basket';
const authEventKey = 'smart-grocery-account-change';
const switchLink = document.querySelector(signup ? '#loginLink a' : '#signupLink a');

document.getElementById('signupLink').hidden = signup;
document.getElementById('loginLink').hidden = !signup;
if (next === 'basket' || next === 'orders') switchLink.search = 'next=' + next;

let guestBasket;
if (next === 'basket') {
  try {
    const saved = JSON.parse(localStorage.getItem(guestBasketKey));
    if (saved && typeof saved === 'object' && !Array.isArray(saved) && Object.keys(saved).length) guestBasket = saved;
  } catch { /* Log in even when the browser cannot restore its guest basket. */ }
  document.getElementById('basketImportNote').hidden = !guestBasket;
}

if (signup) {
  document.getElementById('usernameHint').hidden = false;
  username.setAttribute('aria-describedby', 'usernameHint');
  password.autocomplete = 'new-password';
  password.minLength = 15;
  document.getElementById('passwordHint').hidden = false;
  password.setAttribute('aria-describedby', 'passwordHint');
}

toggle.addEventListener('click', () => {
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  toggle.textContent = show ? 'Hide' : 'Show';
  toggle.setAttribute('aria-pressed', String(show));
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  error.hidden = true;
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.value, password: password.value, guestBasket })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    password.value = '';
    try {
      if (guestBasket) localStorage.removeItem(guestBasketKey);
      localStorage.setItem(authEventKey, crypto.randomUUID());
    } catch { /* The server session works without local storage. */ }
    location.replace(target);
  } catch (failure) {
    error.textContent = failure.message === 'Failed to fetch' ? 'Could not reach the store. Please try again.' : failure.message;
    error.hidden = false;
    submit.disabled = false;
  }
});
