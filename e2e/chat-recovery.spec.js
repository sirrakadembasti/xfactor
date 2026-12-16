import { expect, test } from '@playwright/test';

const patched = {
  id: 'patched-stock', title: 'Onarılmış stok projesi', status: 'paused', revision: 3,
  repairPreparation: { available: true }, repairSemanticReview: { available: true },
  reverification: { available: true, revision: 3 },
  workflow: { controlledRepair: { phase: 'patched', proposal: {
    summary: 'Hedef kaydı', ready: true,
    targets: Array.from({ length: 12 }, (_, index) => ({ path: `src/target-${index}.ts`, instructions: 'Önceki hedef kaydı' }))
  } } },
  chatHistory: Array.from({ length: 32 }, (_, index) => ({ id: index, role: index % 2 ? 'model' : 'user',
    parts: [{ text: `Kayıtlı sohbet mesajı ${index}` }] }))
};
const pending = { id: 'pending-other', title: 'Diğer proje', status: 'pending_approval',
  revision: 4, planScopeReview: { valid: true }, chatHistory: [] };

async function mockProjects(page) {
  await page.routeWebSocket('**/ws', () => {});
  await page.route('**/api/**', async route => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (pathname === '/api/session') return route.fulfill({ json: { user: { username: 'e2e', isAdmin: false } } });
    if (pathname === '/api/projects') return route.fulfill({ json: [patched, pending] });
    if (pathname === `/api/projects/${patched.id}`) return route.fulfill({ json: patched });
    if (pathname === `/api/projects/${pending.id}`) return route.fulfill({ json: pending });
    if (pathname === `/api/projects/${pending.id}/approve`) {
      return route.fulfill({ status: 409, json: { error: 'Onay reddedildi' } });
    }
    if (pathname.endsWith('/logs')) return route.fulfill({ json: [{
      id: 1, agent: 'Manager', action: 'start', message: 'Korunan DAG ve log kaydı', timestamp: '2026-12-12 15:00:00'
    }] });
    return route.fulfill({ status: 404, json: { error: 'Beklenmeyen test isteği' } });
  });
}

for (const viewport of [{ width: 1088, height: 707 }, { width: 390, height: 707 }]) {
  test(`patched chat keeps recovery, history and input keyboard reachable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await mockProjects(page);
    await page.goto('/');
    const prepare = page.getByRole('button', { name: 'Mevcut çalışmayı koruyan onarım önerisi hazırla' });
    await expect(prepare).toBeVisible();
    await page.reload();
    await expect(prepare).toBeInViewport();
    const operations = page.getByRole('region', { name: 'Proje işlemleri' });
    await operations.focus();
    await page.keyboard.press('Tab');
    await expect(prepare).toBeFocused();
    await expect(page.getByText('Kayıtlı sohbet mesajı 31')).toBeInViewport();
    const history = page.getByRole('region', { name: 'Sohbet geçmişi' });
    const input = page.getByRole('textbox', { name: 'Manager mesajı' });
    await history.focus();
    for (let i = 0; i < 40 && !await input.evaluate(element => element === document.activeElement); i++) {
      await page.keyboard.press('Tab');
    }
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport();
  });
}

test('project drafts stay scoped and a rejected approval preserves the existing logs', async ({ page }) => {
  await mockProjects(page);
  await page.goto('/');
  const input = page.getByRole('textbox', { name: 'Manager mesajı' });
  await input.fill('Yalnızca stok projesine ait taslak');
  await page.getByRole('button', { name: /Diğer proje/ }).click();
  await expect(input).toHaveValue('');
  await page.getByRole('button', { name: 'Canlı Süreç Logları' }).click();
  await expect(page.getByText('Korunan DAG ve log kaydı')).toBeVisible();
  await page.getByRole('button', { name: 'Planı ve onay etkilerini incele' }).click();
  const approve = page.getByRole('button', { name: 'Planı Onayla ve Başlat' });
  await expect(approve).toHaveAccessibleDescription(/Onay üretimi başlatır/);
  await approve.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Onay reddedildi' })).toBeVisible();
  await expect(input).toBeVisible();
  await page.getByRole('button', { name: 'Canlı Süreç Logları' }).click();
  await expect(page.getByText('Korunan DAG ve log kaydı')).toBeVisible();
});
