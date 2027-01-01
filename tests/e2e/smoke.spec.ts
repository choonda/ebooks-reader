import { expect, test } from '@playwright/test';

test.describe('ebooks-reader E2E & Responsive Smoke Suite', () => {
  test('renders Warm Editorial bookshelf in default zh, toggles en/zh (TC-I18N-01), and switches themes', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/');
    await expect(page).toHaveURL(/\/library/);
    await expect(page.getByRole('heading', { name: '我的书架' })).toBeVisible();
    await expect(page.getByText('本地环境尚未完成配置')).toBeVisible();

    // Verify no horizontal overflow across Desktop (1440x900) and Mobile (390x844)
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow).toBe(false);

    // Switch locale zh -> en live
    await page.getByRole('button', { name: /切换界面语言|Switch interface language/i }).first().click();
    await expect(page.getByRole('heading', { name: 'Bookshelf', exact: true })).toBeVisible();

    // Switch theme Light -> Sepia -> Dark
    await page.getByRole('radio', { name: /Warm Sepia/i }).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia');

    await page.getByRole('radio', { name: /Dark Studio/i }).first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // Switch back to zh
    await page.getByRole('button', { name: /Switch interface language/i }).first().click();
    await expect(page.getByRole('heading', { name: '我的书架' })).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('navigates cleanly across Discover, Notes, Global AI Chat, Stats, Settings, and Login', async ({
    page,
  }) => {
    const routes = [
      { path: '/discover', heading: /在线书库发现/ },
      { path: '/notes', heading: /划线、标签与跨书检索/ },
      { path: '/chat', heading: /全库 AI 知识问答/ },
      { path: '/stats', heading: /阅读统计与年度热力图/ },
      { path: '/settings', heading: /偏好设置与多模型配置/ },
      { path: '/login', heading: /进入私人书房/ },
    ];

    for (const route of routes) {
      const response = await page.goto(route.path);
      expect(response?.status()).toBe(200);
      await expect(page.getByRole('heading', { name: route.heading })).toBeVisible();

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      );
      expect(overflow).toBe(false);
    }
  });

  test('ReaderShell supports F-key Zero-Chrome toggle on Desktop (TC-RDR-03) and Bottom Sheet on Mobile (TC-RDR-04)', async ({
    page,
  }) => {
    await page.goto('/read/00000000-0000-4000-8000-000000000001');
    const shell = page.locator('[data-layout-mode]');
    await expect(shell).toBeVisible();

    const viewport = page.viewportSize();
    if (viewport && viewport.width >= 1024) {
      // Desktop: toggle 3-panel -> Pure (F) -> back
      await page.getByRole('button', { name: '三栏' }).click();
      await expect(shell).toHaveAttribute('data-layout-mode', 'three-panel');
      await expect(page.getByTestId('reader-right-panel')).toBeVisible();

      await page.keyboard.press('f');
      await expect(shell).toHaveAttribute('data-layout-mode', 'pure');

      await page.keyboard.press('f');
      await expect(shell).toHaveAttribute('data-layout-mode', 'three-panel');
    } else {
      // Mobile: verify zero overflow and swipeable Bottom Sheet opens
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      );
      expect(overflow).toBe(false);

      await page.getByRole('button', { name: 'AI 伴读' }).click();
      await expect(page.getByRole('dialog', { name: '阅读伴侣面板' })).toBeVisible();
    }
  });
});
