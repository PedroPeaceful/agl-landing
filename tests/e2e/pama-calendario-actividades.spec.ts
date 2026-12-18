import { test, expect } from '@playwright/test';

const GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';

function calendarPath() {
	return `/movimento-associativo/${GUID}/calendario-actividades`;
}

test('PAMA public calendar: banner, filter, events and detail popup', async ({ page }) => {
	await page.goto(calendarPath());
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page).toHaveTitle('Calendário de Atividades');
	await expect(page.getByRole('heading', { name: 'CÂMARA MUNICIPAL DO BARREIRO' })).toBeVisible();
	await expect(
		page.getByText('Consulte o planeamento estratégico das associações locais.')
	).toBeVisible();
	await expect(page.locator('img.calendar-banner')).toBeVisible();
	await expect(page.locator('.assoc-placeholder')).toHaveText('Todas as Associações');
	await page.waitForSelector('html[data-calendar-ready="true"]');
	await expect(page.locator('.fc-toolbar-title')).toBeVisible();
	await expect(page.locator('.fc-event').first()).toBeVisible();
	await expect(page.locator('.fc-event').filter({ hasText: 'Mercado de Natal' }).first()).toBeVisible();

	await page.locator('.fc-event').filter({ hasText: 'Mercado de Natal' }).first().click();
	const popup = page.locator('.calendar-popup');
	await expect(popup).toBeVisible();
	await expect(popup).toContainText('Associação Recreativa de São João (teste)');
	await expect(popup).toContainText('Mercado de Natal');
	await expect(popup).toContainText(/12\/.*\/\d{4} \d{2}:\d{2} - 25\/.*\/\d{4} \d{2}:\d{2}/);
	await expect(popup).toContainText('Parque 1º Maio');
	await expect(popup).toContainText('Mercado de natal no centro da cidade');
	await page.locator('.close-popup-button').click();
	await expect(popup).not.toBeVisible();

	await page.locator('.assoc-trigger').click();
	await expect(page.locator('.assoc-option')).toHaveCount(2);
	await page.locator('.assoc-option').filter({ hasText: 'Associação de Teste' }).click();
	await expect(page.locator('.fc-event').filter({ hasText: 'Atividade de Teste' }).first()).toBeVisible();
	await expect(page.locator('.fc-event').filter({ hasText: 'Mercado de Natal' })).toHaveCount(0);
});

test('PAMA public calendar: legacy URL 301s to the clean calendar path', async ({ page }) => {
	await page.goto(`/LandingPage?OrganizationId=${GUID}&ScreenName=PAMA_CALENDARVIEW`);
	await expect(page).toHaveURL(new RegExp(`/movimento-associativo/${GUID}/calendario-actividades$`));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.getByRole('heading', { name: 'CÂMARA MUNICIPAL DO BARREIRO' })).toBeVisible();
});
