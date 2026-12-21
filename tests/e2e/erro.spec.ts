import { test, expect } from '@playwright/test';

const GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';
const REFERENCE = '859261dc-25bd-44b8-9a71-9b43e5b45651';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

test('Creatio error page: generic shell, message and retry without reference when none is supplied', async ({
	page
}) => {
	await page.goto('/erro');
	await expect(page).toHaveTitle('Ocorreu um erro');
	await expect(page.getByRole('heading', { name: 'Ocorreu um erro' })).toBeVisible();
	await expect(page.getByText('Não foi possível concluir o pedido.')).toBeVisible();
	await expect(
		page.getByText('Ocorreu um erro. Por favor, tente novamente mais tarde.')
	).toBeVisible();
	await expect(page.locator('.error-reference')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
	await expect(page.locator('.erro-card')).toBeVisible();
	const body = await page.locator('body').innerText();
	expect(body).not.toContain('Registo de Animal');
	expect(body).not.toMatch(/Creatio|TypeError|stack trace|at \w+:/i);
});

test('Creatio error page: shows a valid reference and ignores malformed references', async ({
	page
}) => {
	await page.goto(`/erro?ref=${REFERENCE}`);
	await expect(page.locator('.error-reference')).toContainText(`Referência: ${REFERENCE}`);
	await expect(page.locator('.error-reference code')).toHaveText(REFERENCE);
	await expect(page.getByText('Guarde esta referência para apoio técnico.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();

	await page.goto('/erro?ref=not-a-uuid');
	await expect(page.locator('.error-reference')).toHaveCount(0);
	await expect(page.locator('.error-hint')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Ocorreu um erro' })).toBeVisible();
});

test('Creatio error page: unknown organisation redirects with a reference and safe retry link', async ({
	page
}) => {
	await page.goto('/licenca-animal/22222222-2222-4222-8222-222222222222/pedido');
	await expect(page).toHaveURL(/\/erro\?ref=/);
	await expect(page.getByRole('heading', { name: 'Ocorreu um erro' })).toBeVisible();
	const reference = new URL(page.url()).searchParams.get('ref') ?? '';
	expect(reference).toMatch(UUID_RE);
	await expect(page.locator('.error-reference code')).toHaveText(reference);

	const origin = new URL(page.url()).origin;
	const response = await page.request.get(`${origin}/erro?ref=${reference}`, {
		headers: { referer: `${origin}/concursos-publicos/${GUID}/concursos?start=10` }
	});
	expect(response.status()).toBe(200);
	expect(await response.text()).toContain(
		`href="/concursos-publicos/${GUID}/concursos?start=10"`
	);
});

test('Creatio error page: external referer does not become a retry link', async ({ request }) => {
	const response = await request.get(`/erro?ref=${REFERENCE}`, {
		headers: { referer: 'https://evil.example/phish' }
	});
	expect(response.status()).toBe(200);
	const html = await response.text();
	expect(html).not.toContain('https://evil.example');
	expect(html).toContain('Tentar novamente');
});

test('Creatio error page: unknown legacy token redirects to the shared error page', async ({
	page
}) => {
	await page.goto(
		`/LandingPage?OrganizationId=${GUID}&ScreenName=DOES_NOT_EXIST&Params=${encodeURIComponent('{}')}`
	);
	await expect(page).toHaveURL(/\/erro\?ref=/);
	await expect(page.getByRole('heading', { name: 'Ocorreu um erro' })).toBeVisible();
	const reference = new URL(page.url()).searchParams.get('ref') ?? '';
	expect(reference).toMatch(UUID_RE);
	await expect(page.locator('.error-reference code')).toHaveText(reference);
});
