import { test, expect } from '@playwright/test';

const GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';
const TEST_EMAIL = 'pedro.isidoro@peaceful-evolution.com';

function planoAnualPath() {
	return `/movimento-associativo/${GUID}/plano-anual`;
}

test('PAMA annual plan: Portuguese validation, wizard and submission with the testing email', async ({
	page
}) => {
	await page.goto(planoAnualPath());
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page).toHaveTitle('Plano Anual de Atividades');
	await expect(page.getByRole('heading', { name: 'Plano Anual de Atividades' })).toBeVisible();
	await expect(page.getByText('Câmara Municipal do Barreiro')).toBeVisible();
	await expect(page.getByText('Registe o plano anual e as respetivas atividades')).toBeVisible();

	// Step 1 validation messages are Portuguese.
	await page.getByRole('button', { name: /Continuar para passo 2/i }).click();
	await expect(
		page.getByText('Por favor corrija todos os erros do formulário antes de continuar.')
	).toBeVisible();
	await expect(page.getByText('Campo obrigatório').first()).toBeVisible();

	await page.locator('#associationName').fill('Associação de Teste');
	await page.locator('#associationNif').fill('509442013');
	const year = new Date().getFullYear() + 1;
	await page.locator('#planYear').selectOption(String(year));
	await page.locator('#planTitle').fill('Plano Anual de Teste');
	await page.locator('#summary').fill('Resumo do plano anual de teste.');
	await page.locator('#requesterName').fill('Pedro Isidoro');
	await page.locator('#requesterPhone').fill('+351912345678');
	await page.locator('#requesterEmail').fill(TEST_EMAIL);
	await page.locator('input[type=file]').setInputFiles({
		name: 'plano.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from('%PDF-1.4\n%%EOF\n')
	});
	await expect(page.getByText('plano.pdf')).toBeVisible();

	await page.getByRole('button', { name: /Continuar para passo 2/i }).click();
	await expect(page.getByText('Criar Nova Atividade')).toBeVisible();

	// Activity validation in Portuguese.
	await page.locator('.accordion-toggle').click();
	await page.getByRole('button', { name: /Adicionar Atividade ao Plano/i }).click();
	await expect(page.getByText('Campo obrigatório').first()).toBeVisible();

	await page.locator('#activityTitle').fill('Atividade de Teste');
	await page.locator('#activityDescription').fill('Descrição da atividade de teste.');
	await page.locator('#activityLocation').fill('Barreiro');
	await page.locator('#activityStart').fill(`${year}-06-10T10:00`);
	await page.locator('#activityEnd').fill(`${year}-06-10T12:00`);
	await page.locator('#activityBudget').fill('1500');
	await page.locator('#activityParticipants').fill('50');
	await page.locator('#activityLogisticSupport').fill('Mesas e cadeiras');
	await page.getByRole('button', { name: /Adicionar Atividade ao Plano/i }).click();
	await expect(page.locator('.activity-list-item')).toContainText('Atividade de Teste');
	await expect(page.locator('.activity-list-item')).toContainText('50 participantes');
	await expect(page.locator('.activity-list-item')).toContainText('1500 €');

	await page.getByRole('button', { name: /Finalizar e Submeter Plano/i }).click();
	await expect(page.getByText('Submissão Concluída')).toBeVisible();
	await expect(
		page.getByText(
			'O plano anual da associação Associação de Teste foi submetido com sucesso. As atualizações de estado serão enviadas por e-mail.'
		)
	).toBeVisible();
});

test('PAMA annual plan: legacy URL 301s to the clean plan path', async ({ page }) => {
	await page.goto(`/LandingPage?OrganizationId=${GUID}&ScreenName=PAMA_ACTIVITIES`);
	await expect(page).toHaveURL(new RegExp(`/movimento-associativo/${GUID}/plano-anual$`));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.getByRole('heading', { name: 'Plano Anual de Atividades' })).toBeVisible();
});
