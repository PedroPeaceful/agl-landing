import { test, expect } from '@playwright/test';

const GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';

function cataloguePath() {
	return `/concursos-publicos/${GUID}/concursos`;
}

test('PTP tender catalogue: hero, table, draft exclusion and pagination', async ({ page }) => {
	await page.goto(cataloguePath());
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page).toHaveTitle('Concursos Públicos');
	await expect(page.getByText('Câmara Municipal do Barreiro', { exact: true })).toBeVisible();
	await expect(page.getByText('Plataforma Digital')).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Contratação Pública Digital' })
	).toBeVisible();
	await expect(
		page.getByText(
			'Consulte concursos e acompanhe oportunidades de Câmara Municipal do Barreiro'
		)
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Concursos Públicos' })).toBeVisible();

	const rows = page.locator('.ptp-row');
	await expect(rows).toHaveCount(10);
	await expect(rows.first()).toContainText('Ref_Num_00011');
	await expect(page.locator('.ptp-desktop-results')).not.toContainText('Ref_Num_00012');
	await expect(page.locator('.pagination-counter')).toHaveText('1 a 10 de 11 itens');
	await expect(page.locator('.ptp-desktop-results .ptp-tag').first()).toBeVisible();

	await page.getByRole('link', { name: 'Página 2' }).click();
	await expect(page).toHaveURL(new RegExp(`/concursos-publicos/${GUID}/concursos\\?start=10$`));
	await expect(rows).toHaveCount(1);
	await expect(page.locator('.pagination-counter')).toHaveText('11 a 11 de 11 itens');
	await expect(rows.first()).toContainText('Ref_Num_00001');
});

test('PTP tender catalogue: mobile cards with Portuguese labels and action link', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(cataloguePath());
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.locator('.ptp-desktop-results')).not.toBeVisible();
	await expect(page.locator('.ptp-mobile-results')).toBeVisible();
	const card = page.locator('.ptp-mobile-card').first();
	await expect(card).toBeVisible();
	await expect(card).toContainText('Referência');
	await expect(card).toContainText('Estado');
	await expect(card).toContainText('Categoria');
	await expect(card).toContainText('Título');
	await expect(card).toContainText('Data limite');
	await expect(card).toContainText('Descrição');
	await expect(card).toContainText('Ver concurso');
	await expect(card.getByRole('link', { name: /Ver concurso/ })).toHaveAttribute(
		'href',
		`/concursos-publicos/${GUID}/concursos/11111111-1111-4111-8111-000000000011`
	);
});

test('PTP tender catalogue: legacy PTP_TENDERS URL 301s to the clean path with start', async ({ page }) => {
	await page.goto(
		`/LandingPage?OrganizationId=${GUID}&ScreenName=PTP_TENDERS&Params=${encodeURIComponent('{"StartIndex":10}')}`
	);
	await expect(page).toHaveURL(new RegExp(`/concursos-publicos/${GUID}/concursos\\?start=10$`));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.locator('.pagination-counter')).toHaveText('11 a 11 de 11 itens');
});
