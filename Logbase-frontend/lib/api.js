import { markReachable } from '@/lib/connection';
import { cacheClear, cacheGet, cachePut } from '@/lib/offline';
import { getActiveShopId, scopedKey, forgetShop } from '@/lib/shopStorage';
import { inAppPlanMessage, isPlansHidden } from '@/lib/nativeApp';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

const SALE_TIMEOUT_MS = 20000;
const OFFLINE_MESSAGE = 'You are offline, or the server cannot be reached. Check your internet connection and try again.';

/* ------------------------------------------------------------------ */
/* Token storage                                                      */
/* ------------------------------------------------------------------ */

const TOKEN_KEY = 'logbase_token';
const RETURNING_KEY = 'logbase_returning'; // set once someone has signed in on this device (see components/site/ReturnVisitRedirect.js)
const OLD_TOKEN_KEYS = ['logg_token', 'loggr_token']; // the app's earlier names: people who are already signed in stay signed in

function getToken() {
  if (typeof window === 'undefined') return null;
  const current = localStorage.getItem(TOKEN_KEY);
  if (current) return current;
  for (const key of OLD_TOKEN_KEYS) {
    const old = localStorage.getItem(key);
    if (old) {
      localStorage.setItem(TOKEN_KEY, old);
      OLD_TOKEN_KEYS.forEach((k) => localStorage.removeItem(k));
      return old;
    }
  }
  return null;
}

// A new sign-in or a sign-out starts with a clean saved copy, so the next person never sees the last person's data.
// (Sales waiting in the outbox are NOT touched: they belong to whoever recorded them and are sent when they sign in again.)
function setToken(token) {
  cacheClear();
  forgetShop(); // the next person starts in the main store
  localStorage.setItem(TOKEN_KEY, token);
  OLD_TOKEN_KEYS.forEach((k) => localStorage.removeItem(k));
  // remember that LogBase has been used on this device: the home page then opens the app / sign-in page instead of the sales page
  try {
    if (!localStorage.getItem(RETURNING_KEY)) localStorage.setItem(RETURNING_KEY, new Date().toISOString());
  } catch {}
}

function clearToken() {
  cacheClear();
  forgetShop();
  localStorage.removeItem(TOKEN_KEY);
  OLD_TOKEN_KEYS.forEach((k) => localStorage.removeItem(k));
}

// If the backend says our token is no longer valid, drop it and go to login.
function handleUnauthorized() {
  clearToken();
  if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
    window.location.href = '/login';
  }
}

/* ------------------------------------------------------------------ */
/* Core request helper                                                */
/* ------------------------------------------------------------------ */

// fetch(), but a request that cannot reach the server becomes an error with `offline: true`
// (so pages and the outbox can tell "no connection" from "the server said no"), and the connection state is kept up to date.
// timeoutMs: give up waiting after this long and treat it like "no connection" (a poor connection can hang for minutes).
// The server may still have received the request, which is why sales carry an id that makes a repeat harmless.
async function send(url, options, timeoutMs) {
  let res;
  let timer;
  try {
    if (timeoutMs) {
      const controller = new AbortController();
      timer = setTimeout(() => controller.abort(), timeoutMs);
      res = await fetch(url, { ...options, signal: controller.signal });
    } else {
      res = await fetch(url, options);
    }
  } catch {
    markReachable(false);
    const err = new Error(OFFLINE_MESSAGE);
    err.offline = true;
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
  markReachable(true);
  return res;
}

// Is the server answering? (used to notice that the connection is back)
export async function pingServer() {
  try {
    const res = await send(`${API_URL}/health`, { method: 'GET', cache: 'no-store' }, 8000);
    return res.ok;
  } catch {
    return false;
  }
}

async function apiRequest(path, { method = 'GET', body, auth = false, timeoutMs } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    // the store this person is working in (empty = the main store)
    const shopId = getActiveShopId();
    if (shopId) headers['X-Shop-Id'] = shopId;
  }

  // Signed-in pages keep a copy of what the server last said, so they still open with no connection.
  const saveCopy = method === 'GET' && auth;

  let res;
  try {
    res = await send(
      `${API_URL}${path}`,
      {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      },
      timeoutMs
    );
  } catch (err) {
    if (saveCopy && err.offline) {
      const copy = await cacheGet(scopedKey(path));
      if (copy) return copy.data;
    }
    throw err;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && auth) handleUnauthorized();
    const planLimit = res.status === 402 && isPlansHidden() && data.message; // inside the store app: no upgrade instructions
    const err = new Error(planLimit ? inAppPlanMessage(data.message) : data.message || 'Something went wrong');
    err.status = res.status; // lets a page tell "your plan does not allow this" (402) from other problems
    if (data.code) err.code = data.code; // a short name for the problem, when the server gives one (e.g. NO_ACCOUNT)
    err.data = data; // the rest of the answer (e.g. the email and name Google gave)
    throw err;
  }

  if (saveCopy) cachePut(scopedKey(path), data);
  return data;
}

/* ------------------------------------------------------------------ */
/* Auth                                                               */
/* ------------------------------------------------------------------ */

export function registerBusiness(payload) {
  return apiRequest('/auth/register', { method: 'POST', body: payload });
}

export function login(payload) {
  return apiRequest('/auth/login', { method: 'POST', body: payload });
}

// Continue with Google. { credential } logs in the account with that Google email (or fails with code NO_ACCOUNT);
// { credential, businessName, businessType, plan, interval, referralCode } creates the business when there is no account yet.
export function googleAuth(payload) {
  return apiRequest('/auth/google', { method: 'POST', body: payload });
}

// Forgot password: asks for a reset link by email. The answer is the same whether or not the email has an account.
export function forgotPassword(email) {
  return apiRequest('/auth/forgot-password', { method: 'POST', body: { email } });
}

// token comes from the emailed link
export function resetPassword(token, password) {
  return apiRequest('/auth/reset-password', { method: 'POST', body: { token, password } });
}

// Changing the login email: step 1 (from the profile) sends a link to the new address; step 2 is opening that link.
export function requestEmailChange(newEmail, password) {
  return apiRequest('/auth/me/email', { method: 'POST', body: { newEmail, password }, auth: true });
}

export function confirmEmailChange(token) {
  return apiRequest('/auth/confirm-email', { method: 'POST', body: { token } });
}

export function getMe() {
  return apiRequest('/auth/me', { auth: true });
}

// Change your own name / phone (the owner can also send businessName). Returns the updated user.
export function updateMe(payload) {
  return apiRequest('/auth/me', { method: 'PATCH', body: payload, auth: true });
}

// Sends one picture as multipart form data (apiRequest only sends JSON).
async function uploadPicture(path, field, file) {
  const formData = new FormData();
  formData.append(field, file);

  const res = await send(`${API_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    throw new Error(data.message || 'Upload failed');
  }
  return data;
}

// Your own profile photo and cover picture. Each returns the updated user (with photoUrl / coverUrl).
// A staff can add each one once; after that only the administrator can change it (the server says so).
export function uploadMyPhoto(file) {
  return uploadPicture('/auth/me/photo', 'photo', file);
}

export function deleteMyPhoto() {
  return apiRequest('/auth/me/photo', { method: 'DELETE', auth: true });
}

export function uploadMyCover(file) {
  return uploadPicture('/auth/me/cover', 'cover', file);
}

export function deleteMyCover() {
  return apiRequest('/auth/me/cover', { method: 'DELETE', auth: true });
}

// A staff's photo and cover picture (administrator only)
export function uploadStaffPhoto(id, file) {
  return uploadPicture(`/auth/staff/${id}/photo`, 'photo', file);
}

export function deleteStaffPhoto(id) {
  return apiRequest(`/auth/staff/${id}/photo`, { method: 'DELETE', auth: true });
}

export function uploadStaffCover(id, file) {
  return uploadPicture(`/auth/staff/${id}/cover`, 'cover', file);
}

export function deleteStaffCover(id) {
  return apiRequest(`/auth/staff/${id}/cover`, { method: 'DELETE', auth: true });
}

export async function changePassword(payload) {
  const data = await apiRequest('/auth/change-password', { method: 'POST', body: payload, auth: true });
  // every older login stops working when the password changes; the answer carries a fresh one so this browser stays signed in
  if (data && data.token) setToken(data.token);
  return data;
}

// Delete your own account. A staff: their login. The owner: the whole business (also needs confirm: 'DELETE').
export async function deleteMyAccount(payload) {
  return apiRequest('/auth/me/delete', { method: 'POST', body: payload, auth: true });
}

// Find an item by its IMEI / serial number (or the last digits of it): where it came from, who bought it, the warranty.
export function lookupSerial(q) {
  return apiRequest(`/serials/lookup?q=${encodeURIComponent(q)}`, { auth: true });
}

// The numbers of a product's units that are on the shelf (the sale form offers them while typing)
export function availableSerials(productId, variantId) {
  const query = `product=${encodeURIComponent(productId)}${variantId ? `&variant=${encodeURIComponent(variantId)}` : ''}`;
  return apiRequest(`/serials/available?${query}`, { auth: true });
}

// Every IMEI / serial number recorded for a product (on the shelf, sold, written off), and how many of the pieces have one.
export function listProductSerials(productId) {
  return apiRequest(`/serials/product/${productId}`, { auth: true });
}

// Records numbers for pieces the shop already holds. body: { serials: 'text or list', variant? }
export function addProductSerials(productId, body) {
  return apiRequest(`/serials/product/${productId}`, { method: 'POST', body, auth: true });
}

// Corrects a number (or the colour / size it is under) of a unit that is not sold. body: { serial?, variant? }
export function updateSerialUnit(unitId, body) {
  return apiRequest(`/serials/${unitId}`, { method: 'PUT', body, auth: true });
}

// Takes a number off the record (the stock count does not change)
export function removeSerialUnit(unitId) {
  return apiRequest(`/serials/${unitId}`, { method: 'DELETE', auth: true });
}

// Owner + staff of the business (used for the "Sold by" suggestions)
export function listTeam() {
  return apiRequest('/auth/team', { auth: true });
}

// Staff accounts (owner only)
export function listStaff() {
  return apiRequest('/auth/staff', { auth: true });
}

export function inviteStaff(payload) {
  return apiRequest('/auth/invite-staff', { method: 'POST', body: payload, auth: true });
}

// payload can hold: name, password (reset), isActive (switch the account off / on)
export function updateStaff(id, payload) {
  return apiRequest(`/auth/staff/${id}`, { method: 'PATCH', body: payload, auth: true });
}

// Roles the owner has made (a name plus ticked permissions, offered in the dropdown when adding a staff)
export function listRoles() {
  return apiRequest('/roles', { auth: true });
}

export function createRole(payload) {
  return apiRequest('/roles', { method: 'POST', body: payload, auth: true });
}

// payload can hold: name, permissions
export function updateRole(id, payload) {
  return apiRequest(`/roles/${id}`, { method: 'PUT', body: payload, auth: true });
}

export function deleteRole(id) {
  return apiRequest(`/roles/${id}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Categories                                                         */
/* ------------------------------------------------------------------ */

export function listCategories() {
  return apiRequest('/categories', { auth: true });
}

export function createCategory(name) {
  return apiRequest('/categories', { method: 'POST', body: { name }, auth: true });
}

export function renameCategory(id, name) {
  return apiRequest(`/categories/${id}`, { method: 'PUT', body: { name }, auth: true });
}

export function deleteCategory(id) {
  return apiRequest(`/categories/${id}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Products                                                           */
/* ------------------------------------------------------------------ */

export function listProducts(query = '') {
  return apiRequest(`/products${query}`, { auth: true });
}

export function getProduct(id) {
  return apiRequest(`/products/${id}`, { auth: true });
}

export function createProduct(payload) {
  return apiRequest('/products', { method: 'POST', body: payload, auth: true });
}

// Tronixx (the AI helper): reads a message / photos and returns product drafts. Nothing is saved by this call.
export function askTronixx({ message, images, history }) {
  return apiRequest('/tronixx/products', { method: 'POST', auth: true, body: { message, images, history }, timeoutMs: 70000 });
}

// Scan notebook (administrator only): reads photos of a handwritten stock book and returns a row per product line.
// Nothing is saved by this call; the rows are checked on the page and then added with importProducts.
export function scanNotebook(images) {
  return apiRequest('/tronixx/notebook', { method: 'POST', auth: true, body: { images }, timeoutMs: 150000 });
}

export function updateProduct(id, payload) {
  return apiRequest(`/products/${id}`, { method: 'PUT', body: payload, auth: true });
}

export function deleteProduct(id) {
  return apiRequest(`/products/${id}`, { method: 'DELETE', auth: true });
}

// Colour / size variants of a product, each with its own stock
export function addVariant(productId, payload) {
  return apiRequest(`/products/${productId}/variants`, { method: 'POST', body: payload, auth: true });
}

export function updateVariant(productId, variantId, payload) {
  return apiRequest(`/products/${productId}/variants/${variantId}`, {
    method: 'PUT',
    body: payload,
    auth: true,
  });
}

export function deleteVariant(productId, variantId) {
  return apiRequest(`/products/${productId}/variants/${variantId}`, { method: 'DELETE', auth: true });
}

export async function uploadProductImages(id, files) {
  const formData = new FormData();
  Array.from(files).forEach((file) => formData.append('images', file));

  const res = await send(`${API_URL}/products/${id}/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    throw new Error(data.message || 'Upload failed');
  }
  return data;
}

export function deleteProductImage(id, publicId) {
  return apiRequest(`/products/${id}/images/${encodeURIComponent(publicId)}`, {
    method: 'DELETE',
    auth: true,
  });
}

/* ------------------------------------------------------------------ */
/* Customers                                                             */
/* ------------------------------------------------------------------ */

export function listCustomers(query = '') {
  return apiRequest(`/customers${query}`, { auth: true });
}

export function getCustomer(id) {
  return apiRequest(`/customers/${id}`, { auth: true });
}

export function createCustomer(payload) {
  return apiRequest('/customers', { method: 'POST', body: payload, auth: true });
}

export function updateCustomer(id, payload) {
  return apiRequest(`/customers/${id}`, { method: 'PUT', body: payload, auth: true });
}

export function recordCustomerPayment(id, payload) {
  return apiRequest(`/customers/${id}/payments`, { method: 'POST', body: payload, auth: true });
}

// The customer's account as a list (sales, payments, returns) with a running balance.
export function getCustomerStatement(id) {
  return apiRequest(`/customers/${id}/statement`, { auth: true });
}

/* ------------------------------------------------------------------ */
/* Returns, stock adjustments and the activity log                      */
/* ------------------------------------------------------------------ */

// payload: { items: [{ sale, quantity }], restock, refundMethod, reason, note }
export function createReturn(payload) {
  return apiRequest('/returns', { method: 'POST', body: payload, auth: true });
}

export function listReturns(query = '') {
  return apiRequest(`/returns${query}`, { auth: true });
}

// payload: { product, variant?, type, quantity, direction?, note }
export function createStockAdjustment(payload) {
  return apiRequest('/stock-adjustments', { method: 'POST', body: payload, auth: true });
}

export function listStockAdjustments(query = '') {
  return apiRequest(`/stock-adjustments${query}`, { auth: true });
}

// Administrator only. query: ?category=sale&search=ada&before=<date>
export function listActivity(query = '') {
  return apiRequest(`/activity${query}`, { auth: true });
}

/* ------------------------------------------------------------------ */
/* Billing (administrator only)                                       */
/* ------------------------------------------------------------------ */

// Current plan, what is being used, the plans on offer and recent payments.
export function getBilling() {
  return apiRequest('/billing', { auth: true });
}

// plan: 'starter' | 'business', interval: 'monthly' | 'yearly'. Returns { authorizationUrl, reference }:
// send the browser to authorizationUrl to pay on Paystack. The price is worked out on the server.
// autoRenew: true when the person ticked "Renew automatically" (the card they pay with is then kept for renewals).
export function startCheckout(plan, interval, autoRenew = false) {
  return apiRequest('/billing/checkout', { method: 'POST', body: { plan, interval, autoRenew: autoRenew === true }, auth: true });
}

// Starts the free 30-day trial of Starter or Business (once per business, no card). Returns { message, subscription }.
export function startFreeTrial(plan, interval = 'monthly') {
  return apiRequest('/billing/start-trial', { method: 'POST', body: { plan, interval }, auth: true });
}

// Turns automatic renewal on or off. Returns { autoRenew, subscription }.
export function setAutoRenew(enabled) {
  return apiRequest('/billing/auto-renew', { method: 'PUT', body: { enabled: Boolean(enabled) }, auth: true });
}

// Forgets the saved card (and so switches automatic renewal off). Returns { autoRenew }.
export function removeSavedCard() {
  return apiRequest('/billing/card', { method: 'DELETE', auth: true });
}

// Asks the server to check a payment with Paystack (used when the person comes back from paying).
export function verifyPayment(reference) {
  return apiRequest('/billing/verify', { method: 'POST', body: { reference }, auth: true });
}

// Android app: tells our server about a plan just bought with Google Play. The server checks the purchase with Google itself.
export function verifyGooglePurchase(purchaseToken) {
  return apiRequest('/billing/google/verify', { method: 'POST', body: { purchaseToken }, auth: true });
}

/* ------------------------------------------------------------------ */
/* Expenses (administrator only)                                      */
/* ------------------------------------------------------------------ */

// query: ?from=2026-10-01&to=2026-10-31. Returns { expenses, total, byCategory, truncated }.
export function listExpenses(query = '') {
  return apiRequest(`/expenses${query}`, { auth: true });
}

// payload: { category, amount, description, date?, paymentMethod? }
export function createExpense(payload) {
  return apiRequest('/expenses', { method: 'POST', body: payload, auth: true });
}

export function deleteExpense(id) {
  return apiRequest(`/expenses/${id}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Import (administrator only)                                        */
/* ------------------------------------------------------------------ */

// rows: [{ line, name, sellingPrice, ... }], at most 200 at a time. Returns { created, skipped: [{ line, name, reason }], total }.
export function importProducts(rows) {
  return apiRequest('/import/products', { method: 'POST', body: { rows }, auth: true });
}

export function importCustomers(rows) {
  return apiRequest('/import/customers', { method: 'POST', body: { rows }, auth: true });
}

/* ------------------------------------------------------------------ */
/* Sales                                                              */
/* ------------------------------------------------------------------ */

export function listSales(query = '') {
  return apiRequest(`/sales${query}`, { auth: true });
}

export function getSale(id) {
  return apiRequest(`/sales/${id}`, { auth: true });
}

// Records a sale. Photos (if any) are sent together with the sale and saved with it.
// Once recorded, a sale and its photos cannot be changed.
export async function createSale(payload, files = []) {
  if (!files || files.length === 0) {
    return apiRequest('/sales', { method: 'POST', body: payload, auth: true, timeoutMs: SALE_TIMEOUT_MS });
  }

  const formData = new FormData();
  formData.append('payload', JSON.stringify(payload));
  Array.from(files).forEach((file) => formData.append('images', file));

  const res = await send(
    `${API_URL}/sales`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}`, ...(getActiveShopId() ? { 'X-Shop-Id': getActiveShopId() } : {}) },
      body: formData,
    },
    SALE_TIMEOUT_MS * 2 // photos take longer
  );

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    const err = new Error(data.message || 'Could not record the sale');
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Suppliers                                                          */
/* ------------------------------------------------------------------ */

export function listSuppliers(query = '') {
  return apiRequest(`/suppliers${query}`, { auth: true });
}

export function getSupplier(id) {
  return apiRequest(`/suppliers/${id}`, { auth: true });
}

export function createSupplier(payload) {
  return apiRequest('/suppliers', { method: 'POST', body: payload, auth: true });
}

export function updateSupplier(id, payload) {
  return apiRequest(`/suppliers/${id}`, { method: 'PUT', body: payload, auth: true });
}

// Pays off some of what the business owes a supplier (administrator only).
export function recordSupplierPayment(id, payload) {
  return apiRequest(`/suppliers/${id}/payments`, { method: 'POST', body: payload, auth: true });
}

// Adds the supplier to a purchase a staff recorded without one (administrator only).
export function assignPurchaseSupplier(id, payload) {
  return apiRequest(`/purchases/${id}/supplier`, { method: 'PUT', body: payload, auth: true });
}

export function getSupplierStatement(id) {
  return apiRequest(`/suppliers/${id}/statement`, { auth: true });
}

/* ------------------------------------------------------------------ */
/* Purchases                                                          */
/* ------------------------------------------------------------------ */

export function listPurchases(query = '') {
  return apiRequest(`/purchases${query}`, { auth: true });
}

export function getPurchase(id) {
  return apiRequest(`/purchases/${id}`, { auth: true });
}

// Records a purchase. Photos (if any) are sent together with the purchase and saved with it.
// Once recorded, a purchase and its photos cannot be changed.
export async function createPurchase(payload, files = []) {
  if (!files || files.length === 0) {
    return apiRequest('/purchases', { method: 'POST', body: payload, auth: true });
  }

  const formData = new FormData();
  formData.append('payload', JSON.stringify(payload));
  Array.from(files).forEach((file) => formData.append('images', file));

  const res = await send(`${API_URL}/purchases`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}`, ...(getActiveShopId() ? { 'X-Shop-Id': getActiveShopId() } : {}) },
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    throw new Error(data.message || 'Could not record the purchase');
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Admin panel (the LogBase super admin only; the server checks it)    */
/* ------------------------------------------------------------------ */

function query(params) {
  const search = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

export function adminOverview() {
  return apiRequest('/admin/overview', { auth: true });
}

// params: { search, state, sort, page, active }   (active: 'week' = only businesses that did something in the last 7 days)
export function adminBusinesses(params) {
  return apiRequest(`/admin/businesses${query(params)}`, { auth: true });
}

// params: { search, role, page }   everyone with a login
export function adminUsers(params) {
  return apiRequest(`/admin/users${query(params)}`, { auth: true });
}

export function adminBusiness(id) {
  return apiRequest(`/admin/businesses/${id}`, { auth: true });
}

// kind: sales | products | customers | expenses | purchases   (read-only)
export function adminBusinessData(id, kind, page = 1) {
  return apiRequest(`/admin/businesses/${id}/data/${kind}${query({ page })}`, { auth: true });
}

export function adminSetSuspended(id, suspended, reason = '') {
  return apiRequest(`/admin/businesses/${id}/suspend`, { method: 'POST', body: { suspended, reason }, auth: true });
}

export function adminExtendTrial(id, days) {
  return apiRequest(`/admin/businesses/${id}/extend-trial`, { method: 'POST', body: { days }, auth: true });
}

export function adminGrantPlan(id, payload) {
  return apiRequest(`/admin/businesses/${id}/grant-plan`, { method: 'POST', body: payload, auth: true });
}

export function adminEndPlan(id) {
  return apiRequest(`/admin/businesses/${id}/end-plan`, { method: 'POST', body: {}, auth: true });
}

export function adminSendReset(userId) {
  return apiRequest(`/admin/users/${userId}/send-reset`, { method: 'POST', body: {}, auth: true });
}

// Changes the email a person logs in with, straight away (for someone who lost access to the old mailbox)
export function adminChangeUserEmail(userId, email) {
  return apiRequest(`/admin/users/${userId}/email`, { method: 'POST', body: { email }, auth: true });
}

export function adminSetUserActive(userId, isActive) {
  return apiRequest(`/admin/users/${userId}`, { method: 'PATCH', body: { isActive }, auth: true });
}

// params: { status, search, page }
// Referral codes: who may refer, who they referred and what they earned (the LogBase super admin only)
export function adminReferrers(params) {
  return apiRequest(`/admin/referrers${query(params)}`, { auth: true });
}

// What a referrer sees in their own account: { referrer: null } for everyone else
export function getMyReferrals() {
  return apiRequest('/referral/me', { auth: true });
}

// People who already have a LogBase account (to pick a referrer from). params: { search }
export function adminReferralPeople(params) {
  return apiRequest(`/admin/referrers/people${query(params)}`, { auth: true });
}

// payload: { name, phone?, email?, code? (empty = one is made), ratePercent?, notes?, userId? (the LogBase account they sign in with) }
export function adminCreateReferrer(payload) {
  return apiRequest('/admin/referrers', { method: 'POST', body: payload, auth: true });
}

export function adminReferrer(id) {
  return apiRequest(`/admin/referrers/${id}`, { auth: true });
}

// payload: any of { name, phone, email, ratePercent, isActive, notes, userId (null = unlink the LogBase account) }
export function adminUpdateReferrer(id, payload) {
  return apiRequest(`/admin/referrers/${id}`, { method: 'PATCH', body: payload, auth: true });
}

// Records that everything the referrer is owed has been paid to them
export function adminPayReferrer(id, note = '') {
  return apiRequest(`/admin/referrers/${id}/payout`, { method: 'POST', body: { note }, auth: true });
}

/* ------------------------------------------------------------------ */
/* Sales Agents: field people paid by the plan in the Sales Agent handbook */
/* ------------------------------------------------------------------ */

// Money collected on laundry, tailor and repair orders for any dates (from, to, source, method, search)
export function getCollections(params) {
  return apiRequest(`/collections${query(params)}`, { auth: true });
}

// Every laundry, tailor and repair order for any dates, collected ones included (from, to, source, status, basis, search)
export function getOrderHistory(params) {
  return apiRequest(`/collections/orders${query(params)}`, { auth: true });
}

// A Sales Agent's own dashboard: { agent: null } for everyone else
export function getMyAgent() {
  return apiRequest('/agent/me', { auth: true });
}

// Customer service: what the agent has sent to the shops they registered, and how many emails are left today
export function getAgentMail() {
  return apiRequest('/agent/mail', { auth: true });
}

// payload: { shopIds: [businessId], subject, message }. {shop} {owner} {agent} {code} {link} are filled in for each business.
export function sendAgentMail(payload) {
  return apiRequest('/agent/mail', { method: 'POST', body: payload, auth: true });
}

// Withdrawals. The agent saves a bank account (payload { bankName, accountNumber, accountName }) and asks to withdraw everything
// that can be withdrawn now (once a day). The Programme Desk sends the money and marks it paid.
export function saveAgentBank(payload) {
  return apiRequest('/agent/bank', { method: 'PUT', body: payload, auth: true });
}

export function requestAgentWithdrawal() {
  return apiRequest('/agent/withdraw', { method: 'POST', auth: true });
}

// payload: { day? ('YYYY-MM-DD', today or the last 6 days), visits, demos, notes? }
export function saveAgentLog(payload) {
  return apiRequest('/agent/log', { method: 'PUT', body: payload, auth: true });
}

// The page a Sales Agent opens from the "your application was accepted" email. No sign-in: the long code in the link is the key.
// Answers { name, email, phone }, or an error (404) when the link is wrong, used or expired.
export function getAgentInvite(token) {
  return apiRequest(`/agent/invite/${encodeURIComponent(token)}`);
}

// payload: { password, phone? }. Answers { token, user } (signed in), or { existing: true, message } when the email already has a LogBase account.
export function acceptAgentInvite(token, payload) {
  return apiRequest(`/agent/invite/${encodeURIComponent(token)}`, { method: 'POST', body: payload });
}

// PIN sign-in on a phone (store apps). set: { pin, deviceId? } -> { deviceId, secret }; reset adds the account password (Forgot PIN).
export function setDevicePin(payload) {
  return apiRequest('/auth/device-pin', { method: 'POST', body: payload, auth: true });
}

export function resetDevicePin(payload) {
  return apiRequest('/auth/device-pin/reset', { method: 'POST', body: payload, auth: true });
}

export function removeDevicePin(deviceId) {
  return apiRequest('/auth/device-pin', { method: 'DELETE', body: { deviceId }, auth: true });
}

// payload: { userId, deviceId, secret, pin } -> { token, user } like a password login
export function pinLogin(payload) {
  return apiRequest('/auth/pin-login', { method: 'POST', body: payload });
}

// "Register as a Sales Agent" on the sign-up page: payload { name, email, phone, workMode ('field' | 'remote'), city?, about? }. Only saves an application.
export function applyAsAgent(payload) {
  return apiRequest('/agent/apply', { method: 'POST', body: payload });
}

// Admin: the applications nobody has answered yet, and closing one (status: 'accepted' | 'declined')
export function adminAgentApplications() {
  return apiRequest('/admin/agent-applications', { auth: true });
}

export function adminCloseAgentApplication(id, status) {
  return apiRequest(`/admin/agent-applications/${id}`, { method: 'PATCH', body: { status }, auth: true });
}

// Send the "accepted" email again (a new link; the old one stops working). Answers { invite: { sent, reason, link }, ...the agent }
export function adminInviteAgent(id) {
  return apiRequest(`/admin/agents/${id}/invite`, { method: 'POST', auth: true });
}

// params: { search }
export function adminAgents(params) {
  return apiRequest(`/admin/agents${query(params)}`, { auth: true });
}

// payload: { name, phone?, email?, code? (empty = one is made), rank? ('agent' | 'senior' | 'lead'), notes?, userId? }
export function adminCreateAgent(payload) {
  return apiRequest('/admin/agents', { method: 'POST', body: payload, auth: true });
}

export function adminAgent(id) {
  return apiRequest(`/admin/agents/${id}`, { auth: true });
}

// payload: any of { name, phone, email, rank, isActive, notes, userId (null = unlink the LogBase account) }
export function adminUpdateAgent(id, payload) {
  return apiRequest(`/admin/agents/${id}`, { method: 'PATCH', body: payload, auth: true });
}

// Admin: the withdrawal requests of the Sales Agents (status: 'pending' (default) | 'paid' | 'rejected' | 'all')
export function adminAgentWithdrawals(status) {
  return apiRequest(`/admin/agent-withdrawals${query({ status })}`, { auth: true });
}

// The money was sent to the agent's bank account (reference = the transfer reference, optional)
export function adminPayAgentWithdrawal(id, reference = '') {
  return apiRequest(`/admin/agent-withdrawals/${id}/pay`, { method: 'POST', body: { reference }, auth: true });
}

// Turn a request down with a reason; the money goes back to the agent's balance
export function adminRejectAgentWithdrawal(id, reason) {
  return apiRequest(`/admin/agent-withdrawals/${id}/reject`, { method: 'POST', body: { reason }, auth: true });
}

// Records that everything the agent is owed has been paid to them
export function adminPayAgent(id, note = '') {
  return apiRequest(`/admin/agents/${id}/payout`, { method: 'POST', body: { note }, auth: true });
}

// payload: { amount (naira; negative takes money back), note }
export function adminAdjustAgent(id, payload) {
  return apiRequest(`/admin/agents/${id}/adjust`, { method: 'POST', body: payload, auth: true });
}

// How every agent did in one week (week = any day of it; empty = the last finished week)
export function adminAgentsWeekly(week) {
  return apiRequest(`/admin/agents/weekly${query({ week })}`, { auth: true });
}

// Credits the weekly bonus to the ticked agents (ids) who reached all three targets that week
export function adminCreditWeekly(week, agents) {
  return apiRequest('/admin/agents/weekly', { method: 'POST', body: { week, agents }, auth: true });
}

export function adminPayments(params) {
  return apiRequest(`/admin/payments${query(params)}`, { auth: true });
}

// params: { search, business, before }
export function adminActivity(params) {
  return apiRequest(`/admin/activity${query(params)}`, { auth: true });
}

export function adminLog(params) {
  return apiRequest(`/admin/log${query(params)}`, { auth: true });
}

export function adminEmailAudiences() {
  return apiRequest('/admin/email/audiences', { auth: true });
}

// payload: { audience, businessId, subject, message, dryRun }
export function adminSendEmail(payload) {
  return apiRequest('/admin/email', { method: 'POST', body: payload, auth: true, timeoutMs: 60000 });
}

/* ------------------------------------------------------------------ */
/* Item swaps (a swap itself is recorded with createSale + a tradeIn)  */
/* ------------------------------------------------------------------ */

export function listSwaps(query = '') {
  return apiRequest(`/swaps${query}`, { auth: true });
}

/* ------------------------------------------------------------------ */
/* Repair jobs                                                         */
/* ------------------------------------------------------------------ */

// params: { status, search }
export function listRepairs(params) {
  return apiRequest(`/repairs${query(params)}`, { auth: true });
}

export function getRepair(id) {
  return apiRequest(`/repairs/${id}`, { auth: true });
}

// The job carries its own id (clientId), so pressing Save twice, or a lost answer, never makes two jobs.
export function createRepair(payload) {
  return apiRequest('/repairs', { method: 'POST', body: payload, auth: true, timeoutMs: SALE_TIMEOUT_MS });
}

export function updateRepair(id, payload) {
  return apiRequest(`/repairs/${id}`, { method: 'PATCH', body: payload, auth: true });
}

// extra: { free: true } confirms that a job with no price is handed over free of charge
export function setRepairStatus(id, status, note, extra) {
  return apiRequest(`/repairs/${id}/status`, { method: 'POST', body: { status, note, ...(extra || {}) }, auth: true });
}

export function addRepairPayment(id, payload) {
  return apiRequest(`/repairs/${id}/payments`, { method: 'POST', body: payload, auth: true });
}

// payload: { product, variant?, quantity } for a spare part from stock, or { name, quantity, cost? } for one that is not
export function addRepairPart(id, payload) {
  return apiRequest(`/repairs/${id}/parts`, { method: 'POST', body: payload, auth: true });
}

export function removeRepairPart(id, partId) {
  return apiRequest(`/repairs/${id}/parts/${partId}`, { method: 'DELETE', auth: true });
}

export function deleteRepair(id) {
  return apiRequest(`/repairs/${id}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Laundry register                                                    */
/* ------------------------------------------------------------------ */

// the list of clothing types and their prices
export function listLaundryItems() {
  return apiRequest('/laundry/items', { auth: true });
}

export function createLaundryItem(payload) {
  return apiRequest('/laundry/items', { method: 'POST', body: payload, auth: true });
}

export function updateLaundryItem(id, payload) {
  return apiRequest(`/laundry/items/${id}`, { method: 'PUT', body: payload, auth: true });
}

export function deleteLaundryItem(id) {
  return apiRequest(`/laundry/items/${id}`, { method: 'DELETE', auth: true });
}

// params: { status, search }
export function listLaundryOrders(params) {
  return apiRequest(`/laundry${query(params)}`, { auth: true });
}

export function getLaundryOrder(id) {
  return apiRequest(`/laundry/${id}`, { auth: true });
}

export function createLaundryOrder(payload) {
  return apiRequest('/laundry', { method: 'POST', body: payload, auth: true, timeoutMs: SALE_TIMEOUT_MS });
}

export function updateLaundryOrder(id, payload) {
  return apiRequest(`/laundry/${id}`, { method: 'PATCH', body: payload, auth: true });
}

// `extra` can carry the delivery details to save with the new status: { handover, deliveryAddress, deliveryFee, riderName, riderPhone }
export function setLaundryStatus(id, status, note, extra) {
  return apiRequest(`/laundry/${id}/status`, { method: 'POST', body: { ...(extra || {}), status, note }, auth: true });
}

// Today at a glance, the last 30 days and the orders that need attention
export function getLaundryOverview() {
  return apiRequest('/laundry/overview', { auth: true });
}

// Every clothing item and the pieces worked on (range: today, week, month or all). Owner only.
export function getLaundryWorked(range) {
  return apiRequest(`/laundry/worked?range=${encodeURIComponent(range || 'month')}`, { auth: true });
}

// One clothing item opened up: every piece of it worked on, with all the details
export function getLaundryWorkedItem(key, range) {
  return apiRequest(`/laundry/worked/${encodeURIComponent(key)}?range=${encodeURIComponent(range || 'month')}`, { auth: true });
}

export function addLaundryPayment(id, payload) {
  return apiRequest(`/laundry/${id}/payments`, { method: 'POST', body: payload, auth: true });
}

export function deleteLaundryOrder(id) {
  return apiRequest(`/laundry/${id}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Stores and stock transfers                                         */
/* ------------------------------------------------------------------ */

export function listShops() {
  return apiRequest('/shops', { auth: true });
}

export function createShop(payload) {
  return apiRequest('/shops', { method: 'POST', body: payload, auth: true });
}

export function updateShop(id, payload) {
  return apiRequest(`/shops/${id}`, { method: 'PATCH', body: payload, auth: true });
}

export function listTransfers(params = '') {
  return apiRequest(`/transfers${params}`, { auth: true });
}

export function getTransfer(id) {
  return apiRequest(`/transfers/${id}`, { auth: true });
}

export function createTransfer(payload) {
  return apiRequest('/transfers', { method: 'POST', body: payload, auth: true });
}

export function acceptTransfer(id) {
  return apiRequest(`/transfers/${id}/accept`, { method: 'POST', body: {}, auth: true });
}

export function declineTransfer(id, reason) {
  return apiRequest(`/transfers/${id}/decline`, { method: 'POST', body: { reason }, auth: true });
}

export function cancelTransfer(id, reason) {
  return apiRequest(`/transfers/${id}/cancel`, { method: 'POST', body: { reason }, auth: true });
}

export function restoreProduct(id) {
  return apiRequest(`/products/${id}/restore`, { method: 'POST', body: {}, auth: true });
}

export function setLowStockThreshold(threshold) {
  return apiRequest('/products/low-stock-threshold', { method: 'PUT', body: { threshold }, auth: true });
}

/* ------------------------------------------------------------------ */
/* Settings, approvals and alerts                                      */
/* ------------------------------------------------------------------ */

// The business identity, preferences and approval rules. Everyone reads them; only the administrator saves.
export function getSettings() {
  return apiRequest('/settings', { auth: true });
}

export function saveOrganization(payload) {
  return apiRequest('/settings/organization', { method: 'PUT', body: payload, auth: true });
}

export function savePreferences(payload) {
  return apiRequest('/settings/preferences', { method: 'PUT', body: payload, auth: true });
}

export function saveApprovalPolicies(payload) {
  return apiRequest('/settings/approval-policies', { method: 'PUT', body: payload, auth: true });
}

export function uploadLogo(file) {
  return uploadPicture('/settings/logo', 'logo', file);
}

export function deleteLogo() {
  return apiRequest('/settings/logo', { method: 'DELETE', auth: true });
}

// params: { status: 'pending' | 'approved' | 'declined' | 'cancelled' | 'failed' }
export function listApprovals(params) {
  return apiRequest(`/approvals${query(params)}`, { auth: true });
}

export function approveRequest(id) {
  return apiRequest(`/approvals/${id}/approve`, { method: 'POST', body: {}, auth: true, timeoutMs: 70000 });
}

export function declineRequest(id, note) {
  return apiRequest(`/approvals/${id}/decline`, { method: 'POST', body: { note }, auth: true });
}

export function cancelRequest(id) {
  return apiRequest(`/approvals/${id}/cancel`, { method: 'POST', body: {}, auth: true });
}

// params: { unread: true, limit }
export function listNotifications(params) {
  return apiRequest(`/notifications${query(params)}`, { auth: true });
}

export function markNotificationRead(id) {
  return apiRequest(`/notifications/${id}/read`, { method: 'POST', body: {}, auth: true });
}

export function markAllNotificationsRead() {
  return apiRequest('/notifications/read-all', { method: 'POST', body: {}, auth: true });
}

export function getNotificationPrefs() {
  return apiRequest('/notifications/preferences', { auth: true });
}

// Staff performance: who sold what, flags and commission (the administrator only)
export function getStaffPerformance({ from, to } = {}) {
  return apiRequest(`/staff-performance${query({ from, to })}`, { auth: true });
}

export function markCustomerReminded(id) {
  return apiRequest(`/customers/${id}/reminded`, { method: 'POST', auth: true });
}

export function getExpiry(days = 30) {
  return apiRequest(`/expiry${query({ days })}`, { auth: true });
}

export function getSellFirst() {
  return apiRequest('/expiry/next', { auth: true });
}

export function getInsights(days = 30) {
  return apiRequest(`/insights${query({ days })}`, { auth: true });
}

export function setStaffCommission(userId, percent) {
  return apiRequest('/staff-performance/commission', { method: 'PUT', auth: true, body: { userId, percent } });
}

export function saveCommissionBasis(basis) {
  return apiRequest('/staff-performance/settings', { method: 'PUT', auth: true, body: { basis } });
}

// Phone alerts (push) and the end-of-day report
export function registerPushToken({ token, platform }) {
  return apiRequest('/notifications/push-token', { method: 'POST', auth: true, body: { token, platform } });
}

export function removePushToken(token) {
  return apiRequest('/notifications/push-token', { method: 'DELETE', auth: true, body: { token } });
}

export function getDailyReportSettings() {
  return apiRequest('/notifications/daily-report', { auth: true });
}

export function saveDailyReportSettings(payload) {
  return apiRequest('/notifications/daily-report', { method: 'PUT', auth: true, body: payload });
}

export function sendDailyReportNow() {
  return apiRequest('/notifications/daily-report/test', { method: 'POST', auth: true, body: {} });
}

export function saveNotificationPrefs(payload) {
  return apiRequest('/notifications/preferences', { method: 'PUT', body: payload, auth: true });
}

export { getToken, setToken, clearToken };

/* ------------------------------------------------------------------ */
/* Workers: tailors, what they earned and were paid                   */
/* ------------------------------------------------------------------ */

// params: { kind: 'tailor', active: '1', search }
export function listWorkers(params) {
  return apiRequest(`/workers${query(params)}`, { auth: true });
}

export function getWorker(id) {
  return apiRequest(`/workers/${id}`, { auth: true });
}

export function createWorker(payload) {
  return apiRequest('/workers', { method: 'POST', body: payload, auth: true });
}

export function updateWorker(id, payload) {
  return apiRequest(`/workers/${id}`, { method: 'PATCH', body: payload, auth: true });
}

export function deleteWorker(id) {
  return apiRequest(`/workers/${id}`, { method: 'DELETE', auth: true });
}

// payload: { kind: 'payout' | 'bonus' | 'deduction', amount, description, method, key, advance }
export function addWorkerEntry(id, payload) {
  return apiRequest(`/workers/${id}/entries`, { method: 'POST', body: payload, auth: true });
}

export function deleteWorkerEntry(id, entryId) {
  return apiRequest(`/workers/${id}/entries/${entryId}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Tailor orders, price list of garments, customers' measurements     */
/* ------------------------------------------------------------------ */

// params: { status, search, customer, shop }
export function listTailorOrders(params) {
  return apiRequest(`/tailor${query(params)}`, { auth: true });
}

export function getTailorOverview() {
  return apiRequest(`/tailor/overview${query({ today: localDay() })}`, { auth: true });
}

export function getTailorOrder(id) {
  return apiRequest(`/tailor/${id}`, { auth: true });
}

export function createTailorOrder(payload) {
  return apiRequest('/tailor', { method: 'POST', body: payload, auth: true, timeoutMs: SALE_TIMEOUT_MS });
}

export function updateTailorOrder(id, payload) {
  return apiRequest(`/tailor/${id}`, { method: 'PATCH', body: payload, auth: true });
}

export function setTailorStatus(id, status, note, extra) {
  return apiRequest(`/tailor/${id}/status`, { method: 'POST', body: { ...(extra || {}), status, note }, auth: true });
}

export function addTailorPayment(id, payload) {
  return apiRequest(`/tailor/${id}/payments`, { method: 'POST', body: payload, auth: true });
}

export function addTailorPiece(id, payload) {
  return apiRequest(`/tailor/${id}/pieces`, { method: 'POST', body: payload, auth: true });
}

export function updateTailorPiece(id, pieceId, payload) {
  return apiRequest(`/tailor/${id}/pieces/${pieceId}`, { method: 'PATCH', body: payload, auth: true });
}

export function removeTailorPiece(id, pieceId) {
  return apiRequest(`/tailor/${id}/pieces/${pieceId}`, { method: 'DELETE', auth: true });
}

export function setTailorPieceDone(id, pieceId, done) {
  return apiRequest(`/tailor/${id}/pieces/${pieceId}/done`, { method: 'POST', body: { done }, auth: true });
}

export function addTailorMaterial(id, payload) {
  return apiRequest(`/tailor/${id}/materials`, { method: 'POST', body: payload, auth: true });
}

export function removeTailorMaterial(id, materialId) {
  return apiRequest(`/tailor/${id}/materials/${materialId}`, { method: 'DELETE', auth: true });
}

export function addTailorFitting(id, payload) {
  return apiRequest(`/tailor/${id}/fittings`, { method: 'POST', body: payload, auth: true });
}

export function updateTailorFitting(id, fittingId, payload) {
  return apiRequest(`/tailor/${id}/fittings/${fittingId}`, { method: 'PATCH', body: payload, auth: true });
}

export function removeTailorFitting(id, fittingId) {
  return apiRequest(`/tailor/${id}/fittings/${fittingId}`, { method: 'DELETE', auth: true });
}

export function deleteTailorOrder(id) {
  return apiRequest(`/tailor/${id}`, { method: 'DELETE', auth: true });
}

// Style pictures on a tailor order (`path` is /tailor/<id>)
async function uploadJobPhotos(path, files, extra = '') {
  const formData = new FormData();
  Array.from(files).forEach((file) => formData.append('images', file));
  const res = await send(`${API_URL}${path}/photos${extra}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${getToken()}` },
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    throw new Error(data.message || 'Upload failed');
  }
  return data;
}

export function uploadTailorPhotos(id, files) {
  return uploadJobPhotos(`/tailor/${id}`, files);
}

export function deleteTailorPhoto(id, photoId) {
  return apiRequest(`/tailor/${id}/photos/${photoId}`, { method: 'DELETE', auth: true });
}

export function listTailorStyles() {
  return apiRequest('/tailor/styles', { auth: true });
}

export function createTailorStyle(payload) {
  return apiRequest('/tailor/styles', { method: 'POST', body: payload, auth: true });
}

export function updateTailorStyle(id, payload) {
  return apiRequest(`/tailor/styles/${id}`, { method: 'PATCH', body: payload, auth: true });
}

export function deleteTailorStyle(id) {
  return apiRequest(`/tailor/styles/${id}`, { method: 'DELETE', auth: true });
}

// params: { customer, search }
export function listMeasurements(params) {
  return apiRequest(`/tailor/measurements${query(params)}`, { auth: true });
}

// payload: { customer, label, unit, values: [{ name, value }], notes }
export function saveMeasurements(payload) {
  return apiRequest('/tailor/measurements', { method: 'PUT', body: payload, auth: true });
}

export function deleteMeasurements(id) {
  return apiRequest(`/tailor/measurements/${id}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Dates                                                              */
/* ------------------------------------------------------------------ */

// The person's own today ("2026-10-05"), so "late" and "today" mean their day, not the server's
function localDay() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/* ------------------------------------------------------------------ */
/* Tax & cash records (administrator only)                            */
/* ------------------------------------------------------------------ */

// query: ?from=2026-10-01&to=2026-10-31
export function getTaxSummary(query = '') {
  return apiRequest(`/tax/summary${query}`, { auth: true });
}

// what the records expect in the till for a day ("2026-10-05"), and the count if one was made
export function getCashClose(date = '') {
  return apiRequest(`/tax/cash-close${date ? `?date=${encodeURIComponent(date)}` : ''}`, { auth: true });
}

// payload: { date?, countedCash, note? }
export function saveCashClose(payload) {
  return apiRequest('/tax/cash-close', { method: 'POST', body: payload, auth: true });
}

export function listCashCloses(limit = 30) {
  return apiRequest(`/tax/cash-closes?limit=${limit}`, { auth: true });
}

// Downloads the records summary (a CSV file the person can open in Excel). query: ?from=&to=
export async function downloadTaxExport(query = '') {
  const res = await send(`${API_URL}/tax/export${query}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || 'Could not download the file');
  }
  const blob = await res.blob();
  const match = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = match ? match[1] : 'logbase-records.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ------------------------------------------------------------------ */
/* Insurance: policies, renewals and claims                           */
/* ------------------------------------------------------------------ */

// Sends text fields and files together (apiRequest only sends JSON).
async function sendForm(path, method, fields = {}, files = []) {
  const formData = new FormData();
  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') formData.append(key, String(value));
  });
  files.forEach((file) => formData.append('files', file));
  const headers = { Authorization: `Bearer ${getToken()}` };
  const shopId = getActiveShopId();
  if (shopId) headers['X-Shop-Id'] = shopId;
  const res = await send(`${API_URL}${path}`, { method, headers, body: formData });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) handleUnauthorized();
    throw new Error(data.message || 'Something went wrong');
  }
  return data;
}

// query: ?status=active|due|expired|renewed|cancelled&customer=&q=
export function listPolicies(query = '') {
  return apiRequest(`/policies${query}`, { auth: true });
}

// policies that end in the next `days` days (or ended in the last 60 and were not renewed), each with a WhatsApp message ready
export function listRenewals(days = 30) {
  return apiRequest(`/policies/renewals?days=${days}`, { auth: true });
}

export function getPolicy(id) {
  return apiRequest(`/policies/${id}`, { auth: true });
}

// fields: { customer, policyType, policyNumber?, insurer?, premium?, sumInsured?, startDate, endDate, notes? }, files: File[]
export function createPolicy(fields, files = []) {
  return sendForm('/policies', 'POST', fields, files);
}

export function updatePolicy(id, payload) {
  return apiRequest(`/policies/${id}`, { method: 'PUT', body: payload, auth: true });
}

export function cancelPolicy(id) {
  return apiRequest(`/policies/${id}/cancel`, { method: 'POST', auth: true });
}

// payload: { endDate, startDate?, premium?, policyNumber? }
export function renewPolicy(id, payload) {
  return apiRequest(`/policies/${id}/renew`, { method: 'POST', body: payload, auth: true });
}

// the person opened the WhatsApp message: LogBase only notes it (nothing is sent by LogBase)
export function markPolicyReminded(id) {
  return apiRequest(`/policies/${id}/reminded`, { method: 'POST', auth: true });
}

export function addPolicyDocuments(id, files) {
  return sendForm(`/policies/${id}/documents`, 'POST', {}, files);
}

export function removePolicyDocument(id, docId) {
  return apiRequest(`/policies/${id}/documents/${docId}`, { method: 'DELETE', auth: true });
}

// query: ?status=open|reported|...&policy=&customer=
export function listClaims(query = '') {
  return apiRequest(`/claims${query}`, { auth: true });
}

// fields: { policy, incidentDate, description?, claimedAmount?, claimNumber? }, files: File[]
export function createClaim(fields, files = []) {
  return sendForm('/claims', 'POST', fields, files);
}

// payload: { status?, note?, settledAmount?, claimedAmount?, claimNumber?, description? }
export function updateClaim(id, payload) {
  return apiRequest(`/claims/${id}`, { method: 'PUT', body: payload, auth: true });
}

export function addClaimDocuments(id, files) {
  return sendForm(`/claims/${id}/documents`, 'POST', {}, files);
}

export function removeClaimDocument(id, docId) {
  return apiRequest(`/claims/${id}/documents/${docId}`, { method: 'DELETE', auth: true });
}

/* ------------------------------------------------------------------ */
/* Business Record Report (administrator only) and its shared link    */
/* ------------------------------------------------------------------ */

// query: ?from=2025-10-16&to=2026-10-15&includeTaxId=true
export function previewReport(query = '') {
  return apiRequest(`/report/preview${query}`, { auth: true });
}

export function listReportShares() {
  return apiRequest('/report/shares', { auth: true });
}

// payload: { recipientName, purpose?, from?, to?, days?, includeTaxId?, consent: true }. The answer holds the link's token once.
export function createReportShare(payload) {
  return apiRequest('/report/shares', { method: 'POST', body: payload, auth: true });
}

export function getReportShare(id) {
  return apiRequest(`/report/shares/${id}`, { auth: true });
}

export function revokeReportShare(id) {
  return apiRequest(`/report/shares/${id}/revoke`, { method: 'POST', auth: true });
}

// Opened by the person who got the link: no sign-in.
export async function getSharedReport(token) {
  const res = await send(`${API_URL}/public/report/${encodeURIComponent(token)}`, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || 'This link is not available');
    err.status = res.status;
    throw err;
  }
  return data;
}

// The online shop (mylogbase.com/s/<link>): the owner's settings, and the public page anyone with the link sees.
export function getOnlineShop() {
  return apiRequest('/online-shop', { auth: true });
}

export function saveOnlineShop(payload) {
  return apiRequest('/online-shop', { method: 'PUT', auth: true, body: payload });
}

// Opened by customers: no sign-in.
export async function getPublicShop(slug) {
  const res = await send(`${API_URL}/public/shop/${encodeURIComponent(slug)}`, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || 'This shop is not available');
    err.status = res.status;
    throw err;
  }
  return data;
}

export function getShopProducts() {
  return apiRequest('/online-shop/products', { auth: true });
}

// shows (show: true) or hides (show: false) the products with these ids in the online shop
export function setShopProducts(ids, show) {
  return apiRequest('/online-shop/products', { method: 'PUT', auth: true, body: { ids, show } });
}
