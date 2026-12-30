// The admin order list must follow bank payments without a manual reload.
import { test, expect } from '@playwright/test';

const user = {
  id: '00000000-0000-4000-8000-000000000001',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'admin@example.test',
  user_metadata: { full_name: 'Admin thử' },
  app_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
};
const order = (id, values) => ({
  id,
  customer_name: 'Khách thử',
  phone: '0900000000',
  address: 'Địa chỉ thử',
  payment_method: 'vietqr',
  final_total: 2000,
  paid_amount: 0,
  created_at: '2026-01-01T00:00:00Z',
  order_items: [],
  ...values,
});

async function openAdmin(page) {
  const state = { paid: false, fail: false };
  const expires = Math.floor(Date.now() / 1000) + 86400;
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, exp: expires })}.c2lnbmF0dXJl`;
  const session = {
    access_token: token,
    refresh_token: 'fixture',
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: expires,
    user,
  };
  // Supabase reads its session from a key named after the project, so answer for any project name.
  await page.addInitScript((value) => {
    const read = Storage.prototype.getItem;
    Storage.prototype.getItem = function getItem(key) {
      return /^sb-.+-auth-token$/.test(key) ? value : read.call(this, key);
    };
  }, JSON.stringify(session));
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: user }));
  await page.route('**/rest/v1/**', (route) =>
    route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { success: true } }),
  );
  await page.route('**/api/v1/**', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname.endsWith('/system/status'))
      return route.fulfill({ json: { success: true, is_maintenance_mode: false } });
    if (pathname.endsWith('/me/session'))
      return route.fulfill({ json: { isAdmin: true, profile: { full_name: 'Admin thử' } } });
    if (pathname.endsWith('/admin/orders')) {
      if (state.fail) return route.fulfill({ status: 503, json: { error: 'unavailable' } });
      return route.fulfill({
        json: [
          order('EMO-waiting', {
            status: 'pending_payment',
            payment_status: state.paid ? 'paid' : 'unpaid',
            paid_amount: state.paid ? 2000 : 0,
          }),
          order('EMO-packing', { status: 'confirmed', payment_status: 'paid', paid_amount: 2000 }),
        ],
      });
    }
    return route.fulfill({ status: 503, json: { error: 'unavailable' } });
  });
  await page.goto('/?view=admin');
  return state;
}

test('admin orders show a new payment on their own and keep text being typed', async ({ page }) => {
  test.slow(); // Waits for two real refresh cycles.
  const state = await openAdmin(page);
  const approve = page.getByRole('button', { name: 'Duyệt đơn đã thanh toán' });
  await expect(approve).toBeDisabled();
  for (const summary of await page.getByText('Chi tiết món hàng').all()) await summary.click();
  const tracking = page.getByLabel('Mã vận đơn').last();
  await tracking.fill('GHN-DANG-GO');

  // A failed refresh keeps the current list on screen.
  state.fail = true;
  await page.waitForResponse((response) => response.url().includes('/admin/orders') && response.status() === 503, {
    timeout: 15000,
  });
  await expect(page.getByText('EMO-waiting')).toBeVisible();

  state.fail = false;
  state.paid = true;
  await expect(approve).toBeEnabled({ timeout: 15000 });
  await expect(page.getByText('Đã nhận đủ tiền').first()).toBeVisible();
  await expect(tracking).toHaveValue('GHN-DANG-GO');
});
