import { test, expect } from '@playwright/test';

const GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';
const TEST_EMAIL = 'pedro.isidoro@peaceful-evolution.com';

function adhocPath() {
	return `/movimento-associativo/${GUID}/pedido-extraordinario`;
}

test('PAMA ad-hoc request: Portuguese validation and submission with the testing email', async ({
	page
}) => {
	await page.goto(adhocPath());
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page).toHaveTitle('Pedido Apoio Extraordinário');
	await expect(page.getByRole('heading', { name: 'Pedidos de Apoio Extraordinários' })).toBeVisible();
	await expect(page.getByText('Câmara Municipal do Barreiro')).toBeVisible();
	await expect(page.getByText('Submeter pedidos de apoio extraordinários')).toBeVisible();

	await page.getByRole('button', { name: 'Submeter' }).click();
	await expect(page.getByText('Campo obrigatório').first()).toBeVisible();

	await page.locator('#subject').fill('Pedido de Teste');
	await page.locator('#description').fill('Descrição do pedido de teste.');
	const year = new Date().getFullYear() + 1;
	await page.locator('#desiredSupportStartDate').fill(`${year}-06-10T10:00`);
	await page.locator('#desiredSupportEndDate').fill(`${year}-06-10T12:00`);
	await page.locator('#associationName').fill('Associação de Teste');
	await page.locator('#associationNif').fill('509442013');
	await page.locator('#requesterName').fill('Pedro Isidoro');
	await page.locator('#requesterEmail').fill(TEST_EMAIL);
	await page.locator('#requesterPhone').fill('+351912345678');
	await page.locator('#logisticSupportRequested').fill('Apoio logístico de teste');
	await page.locator('#requestedAmount').fill('1500');

	await page.getByRole('button', { name: 'Submeter' }).click();
	await expect(page.getByText('Submissão Concluída')).toBeVisible();
	await expect(
		page.getByText(
			'O pedido de apoio extraordinário para Associação de Teste foi submetido com sucesso. As atualizações de estado serão enviadas por e-mail.'
		)
	).toBeVisible();
});

test('PAMA ad-hoc request: invalid NIF, e-mail, start date and amount show Portuguese messages', async ({
	page
}) => {
	await page.goto(adhocPath());
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await page.locator('#associationNif').fill('123456788');
	await page.locator('#requesterEmail').fill('invalido');
	await page.locator('#desiredSupportStartDate').fill('2020-01-01T10:00');
	await page.locator('#requestedAmount').fill('0');
	await page.getByRole('button', { name: 'Submeter' }).click();
	await expect(page.getByText('NIF inválido')).toBeVisible();
	await expect(page.getByText('Email inválido')).toBeVisible();
	await expect(
		page.getByText('A data preferêncial de suporte tem de ser superior ao dia de hoje.')
	).toBeVisible();
	await expect(page.getByText('O montante solicitado tem de ser um número superior a zero.')).toBeVisible();
});

test('PAMA ad-hoc request: legacy URL 301s to the clean path', async ({ page }) => {
	await page.goto(`/LandingPage?OrganizationId=${GUID}&ScreenName=PAMA_ADHOCREQUEST`);
	await expect(page).toHaveURL(new RegExp(`/movimento-associativo/${GUID}/pedido-extraordinario$`));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.getByRole('heading', { name: 'Pedidos de Apoio Extraordinários' })).toBeVisible();
});
