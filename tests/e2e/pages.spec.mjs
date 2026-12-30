// Browser checks for the public pages. The backend is faked, so no database is needed.
import { test, expect } from '@playwright/test';

const PRODUCTS = Array.from({ length: 5 }, (_, i) => ({
  id: `sp-${i}`,
  name: `Sản phẩm thử ${i}`,
  price: 200000 + i * 30000,
  active: true,
  image_url: '/assets/hero_bg.png',
  units_per_item: 1,
  try_on_available: true,
  checkout_variants: [{ size: 'M', stock: 3 }],
  details: {
    category: 'Dây chuyền',
    material: 'Bạc S925',
    description: 'Mô tả sản phẩm thử đủ dài để chiếm trọn hai dòng chữ trong thẻ sản phẩm của cửa hàng.',
  },
}));
const ARTICLES = Array.from({ length: 3 }, (_, i) => ({
  id: `bv-${i}`,
  slug: `bai-thu-${i}`,
  title: `Bài viết thử ${i}`,
  excerpt: 'Tóm tắt bài viết thử.',
  content: 'Nội dung bài viết thử.',
  cover_image: '/assets/hero_bg.png',
  category: 'Hướng dẫn',
  published_at: '2026-01-01T00:00:00Z',
  likes_count: 1,
}));

// Holds the system check until `openGate` is called, so the loading state can be inspected.
async function fakeBackend(page, { maintenance = false } = {}) {
  let openGate;
  const gate = new Promise((resolve) => {
    openGate = resolve;
  });
  const requested = [];
  const headers = { 'access-control-allow-origin': '*' };
  const status = async (route) => {
    await gate;
    await route.fulfill({
      headers,
      json: { success: true, is_maintenance_mode: maintenance, maintenance_message: 'Đang bảo trì thử' },
    });
  };
  await page.route('**/api/v1/**', async (route) => {
    const { pathname } = new URL(route.request().url());
    requested.push(pathname);
    if (pathname.endsWith('/system/status')) return status(route);
    if (pathname.endsWith('/catalog'))
      return route.fulfill({ json: { success: true, products: PRODUCTS, settings: { sales_enabled: true } } });
    const slug = pathname.match(/\/articles\/([^/]+)$/)?.[1];
    if (slug)
      return route.fulfill({
        json: { success: true, article: ARTICLES.find((item) => item.slug === slug), comments: [] },
      });
    if (pathname.endsWith('/articles'))
      return route.fulfill({ json: { success: true, articles: ARTICLES, total: ARTICLES.length } });
    return route.fulfill({ status: 503, json: { error: 'unavailable' } });
  });
  await page.route('**/rest/v1/rpc/rpc_get_system_status', status);
  return { openGate, requested };
}

const fullPageSkeleton = (page) => page.locator('[data-page-skeleton]');
const skeletons = (page) => page.locator('main .skeleton-block');
const size = (locator) => locator.evaluate((element) => ({ width: element.offsetWidth, height: element.offsetHeight }));

async function expectSameSize(skeleton, card, tolerance) {
  expect(Math.abs(skeleton.width - card.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(skeleton.height - card.height)).toBeLessThanOrEqual(tolerance);
}

test('shop shows its frame at once and only the products load behind skeletons', async ({ page }) => {
  const { openGate } = await fakeBackend(page);
  await page.goto('/?view=shop');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByPlaceholder('Tìm tên, chất liệu...')).toBeVisible();
  await expect(fullPageSkeleton(page)).toHaveCount(0);
  await expect(skeletons(page)).toHaveCount(8);
  await expect(page.getByText('Sản phẩm thử 0')).toHaveCount(0);
  const skeleton = await size(skeletons(page).first());
  openGate();
  await expect(page.locator('main h3', { hasText: 'Sản phẩm thử' })).toHaveCount(5);
  await expect(skeletons(page)).toHaveCount(0);
  await expectSameSize(skeleton, await size(page.locator('main .group.rounded-2xl').first()), 2);
});

test('maintenance mode never reveals products', async ({ page }) => {
  await page.addInitScript(() => {
    window.sawProduct = false;
    new MutationObserver(() => {
      window.sawProduct ||= document.body?.textContent.includes('Sản phẩm thử') ?? false;
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  const { openGate } = await fakeBackend(page, { maintenance: true });
  await page.goto('/?view=shop');
  await expect(skeletons(page)).toHaveCount(8);
  openGate();
  await expect(page.getByText('Đang bảo trì thử')).toBeVisible();
  expect(await page.evaluate(() => window.sawProduct)).toBe(false);
});

test('articles page shows its frame at once and fits skeletons to the cards', async ({ page }) => {
  const { openGate } = await fakeBackend(page);
  await page.goto('/?view=articles');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(fullPageSkeleton(page)).toHaveCount(0);
  await expect(skeletons(page)).toHaveCount(6);
  const skeleton = await size(skeletons(page).first());
  openGate();
  await expect(page.locator('main article')).toHaveCount(3);
  // Titles and excerpts vary in length, so card heights do too.
  await expectSameSize(skeleton, await size(page.locator('main article').first()), 110);
});

test('an article link loads only the requested article', async ({ page }) => {
  const { openGate, requested } = await fakeBackend(page);
  await page.goto('/?article=bai-thu-1');
  await expect(page.getByRole('button', { name: 'Quay lại Tạp chí' })).toBeVisible();
  await expect(fullPageSkeleton(page)).toHaveCount(0);
  openGate();
  await expect(page.locator('main h1')).toHaveText('Bài viết thử 1');
  expect([...new Set(requested.filter((path) => /\/articles\/./.test(path)))]).toEqual(['/api/v1/articles/bai-thu-1']);
});

test('about page needs no skeleton', async ({ page }) => {
  await fakeBackend(page);
  await page.goto('/?view=about');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.locator('.skeleton-block')).toHaveCount(0);
});

test('home opens the necklace and plays it when focused', async ({ page }) => {
  const { openGate } = await fakeBackend(page);
  openGate();
  await page.goto('/');
  const necklace = page.locator('button[aria-expanded][aria-busy=false]');
  await expect(necklace).toBeVisible({ timeout: 15000 });
  await expect(fullPageSkeleton(page)).toHaveCount(0);
  await expect(necklace).toHaveAttribute('aria-expanded', 'false');
  await necklace.focus();
  // The attribute changes when the 4.2-second animation ends.
  await expect(necklace).toHaveAttribute('aria-expanded', 'true', { timeout: 15000 });
});

test('switching to English and back translates the shop', async ({ page }) => {
  const { openGate } = await fakeBackend(page);
  openGate();
  await page.goto('/?view=shop');
  const title = page.locator('main h1'),
    language = page.locator('header select:visible, nav select:visible').first();
  await expect(title).toHaveText('Cửa Hàng Trang Sức Bạc');
  await language.selectOption('en');
  await expect(title).toHaveText('Fine Silver Jewelry Boutique');
  await language.selectOption('vi');
  await expect(title).toHaveText('Cửa Hàng Trang Sức Bạc');
});
