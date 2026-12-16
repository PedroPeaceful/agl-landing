import { test, expect } from '@playwright/test';

const GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';
const TEST_EMAIL = 'pedro.isidoro@peaceful-evolution.com';

function pedidoPath() {
	return `/licenca-animal/${GUID}/pedido`;
}

const UNKNOWN_GUID = '00000000-0000-4000-8000-000000000000';

test('Canideos page: validation and successful registration with the testing email', async ({ page }) => {
	await page.goto(pedidoPath());
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page).toHaveTitle('Registo de Animal');
	await expect(page.getByRole('heading', { name: 'Registo de Animal' })).toBeVisible();
	await expect(page.getByText('Câmara Municipal do Barreiro')).toBeVisible();
	await expect(
		page.getByText('Preencha os dados do proprietário e do animal.')
	).toBeVisible();

	// Client-side validation mirrors the as-is messages.
	await page.getByRole('button', { name: 'Submeter' }).click();
	await expect(page.getByText('This field is required.').first()).toBeVisible();
	await expect(
		page.getByText('Anexe o documento de vacinação antes de submeter.')
	).toBeVisible();

	await page.getByLabel(/Nome do proprietário/).fill('Maria Silva');
	await page.getByLabel(/E-mail do proprietário/).fill(TEST_EMAIL);
	await page.getByLabel(/Telefone do proprietário/).fill('+351 912 345 678');
	await page.getByLabel(/Nome do animal/).fill('Rex');
	await page.getByLabel(/Número do microchip/).fill('982 000 123 456 789');
	await page.getByLabel(/Espécie/).selectOption('species-dog');
	await page.getByLabel(/Raça/).selectOption('breed-labrador');
	await page.getByLabel('Data de nascimento').fill('2024-05-10');
	await page.getByLabel('Sexo').selectOption('sex-male');
	await page.getByLabel('Cor e marcas').fill('preto com uma mancha branca no peito');
	await page.getByLabel('Peso (Kg)').fill('12.5');
	await page.getByLabel('Notas').fill('Registo de teste');
	await page.getByLabel(/Válido até/).fill('2027-05-10');
	await page.getByLabel(/Veterinário/).fill('Dr. Ana Costa');
	await page.getByLabel('Clínica').fill('Clinica Veterinaria Central');
	await page.locator('input[name="photo"]').setInputFiles({
		name: 'rex.png',
		mimeType: 'image/png',
		buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
	});
	await page.locator('input[name="certificate"]').setInputFiles({
		name: 'certificado.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from('%PDF-1.4\n%%EOF\n')
	});
	await expect(page.getByText('rex.png')).toBeVisible();
	await expect(page.getByText('certificado.pdf')).toBeVisible();

	await page.getByRole('button', { name: 'Submeter' }).click();
	await expect(page.getByText('Submissão concluída!')).toBeVisible();
	await expect(
		page.getByText('O registo de Rex foi submetido com sucesso. Receberá atualizações de estado por e-mail.')
	).toBeVisible();
});

test('Canideos page: legacy URL 301s to the clean path', async ({ page }) => {
	await page.goto(
		`/LandingPage?OrganizationId=${GUID}&ScreenName=CANIDEOS_PETCREATE`
	);
	await expect(page).toHaveURL(new RegExp(`/licenca-animal/${GUID}/pedido$`));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.getByRole('heading', { name: 'Registo de Animal' })).toBeVisible();
});

test('Canideos page: unknown organisation reaches the error page', async ({ page }) => {
	await page.goto(`/licenca-animal/${UNKNOWN_GUID}/pedido`);
	await expect(page).toHaveURL(/\/erro\?ref=/);
	await expect(page.getByRole('heading', { name: 'Ocorreu um erro' })).toBeVisible();
	await expect(page.getByText(/Ocorreu um erro\. Por favor, tente novamente mais tarde\./)).toBeVisible();
});
