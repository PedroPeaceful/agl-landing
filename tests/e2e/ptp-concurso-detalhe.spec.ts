import { test, expect } from '@playwright/test';

const GUID = '557bb62a-a037-4bc6-9f7f-5ac11a2f7094';
const TEST_EMAIL = 'pedro.isidoro@peaceful-evolution.com';
const OPEN_TENDER_ID = '11111111-1111-4111-8111-000000000011';
const EXPIRED_TENDER_ID = '11111111-1111-4111-8111-000000000007';
const NON_PUBLISHED_TENDER_ID = '11111111-1111-4111-8111-000000000010';
const TEN_DOC_TENDER_ID = '11111111-1111-4111-8111-000000000003';

function detailPath(tenderId: string) {
	return `/concursos-publicos/${GUID}/concursos/${tenderId}`;
}

test('PTP tender detail: hero, documents, Portuguese validation and bid submission with files', async ({
	page
}) => {
	await page.goto(detailPath(OPEN_TENDER_ID));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page).toHaveTitle('Detalhe do Concurso');
	await expect(page.getByRole('heading', { name: 'Concurso de Teste 11' })).toBeVisible();
	await expect(page.locator('.ptp-detail-hero__eyebrow')).toHaveText('Ref_Num_00011');
	await expect(page.locator('.ptp-detail-hero .ptp-tag')).toHaveText('Publicado');
	await expect(page.locator('.ptp-detail-meta').nth(0)).toContainText('Data limite');
	await expect(page.locator('.ptp-detail-meta').nth(0)).toContainText('15/11/2027 10:00');
	await expect(page.locator('.ptp-detail-meta').nth(1)).toContainText('Categoria');
	await expect(page.locator('.ptp-detail-meta').nth(1)).toContainText('Construção');
	await expect(page.locator('.ptp-detail-meta').nth(2)).toContainText('Orçamento Estimado');
	await expect(page.locator('.ptp-detail-meta').nth(2)).toContainText(/21\s000,00\s€/);
	await expect(page.locator('.ptp-back-link')).toHaveAttribute(
		'href',
		`/concursos-publicos/${GUID}/concursos`
	);
	await expect(page.locator('.ptp-doc-item').nth(0)).toContainText('Cópia CC - frente');
	await expect(page.locator('.ptp-doc-item').nth(0)).toContainText(
		'Cópia do Cartão de Cidadão (frente).'
	);
	await expect(page.locator('.ptp-doc-item').nth(1)).toContainText('Registo Criminal');

	const toggle = page.getByRole('button', { name: 'Submeter Proposta' });
	await expect(toggle).toHaveAttribute('aria-expanded', 'false');
	await toggle.click();
	await expect(toggle).toHaveAttribute('aria-expanded', 'true');
	const submit = page.getByRole('button', { name: 'Finalizar e Submeter' });
	await submit.click();
	await expect(
		page.getByText('Por favor corrija todos os erros do formulário antes de continuar.')
	).toBeVisible();
	for (const message of [
		'O nome da empresa deve ser preenchido.',
		'NIF inválido.',
		'O nome do contacto deve ser preenchido.',
		'O email de contacto deve ser preenchido.',
		'O valor da proposta deve ser maior do que zero.',
		'A proposta técnica deve ser preenchida.',
		'Por favor, anexe os documentos necessários.'
	]) {
		await expect(page.getByText(message, { exact: true }).first()).toBeVisible();
	}

	await page.locator('#companyName').fill('Empresa de Teste Lda');
	await page.locator('#companyVat').fill('509442013');
	await page.locator('#contactName').fill('Pedro Isidoro');
	await page.locator('#contactEmail').fill(TEST_EMAIL);
	await page.locator('#bidPrice').fill('1234.56');
	await page.locator('#technicalProposal').fill('Proposta técnica de teste submetida na migração.');
	const inputs = page.locator('input[type="file"]');
	await inputs.nth(0).setInputFiles({
		name: 'cc.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from('%PDF-1.4 test')
	});
	await inputs.nth(1).setInputFiles({
		name: 'registo.docx',
		mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
		buffer: Buffer.from('docx test')
	});
	await expect(page.locator('.ptp-upload__filename')).toHaveCount(2);
	await expect(page.getByText('Por favor, anexe os documentos necessários.')).toHaveCount(0);
	await submit.click();
	await expect(page.locator('.ptp-success-panel')).toBeVisible();
	await expect(page.locator('.ptp-success-panel')).toContainText('Submissão Concluída');
	await expect(page.locator('.ptp-success-panel')).toContainText(
		'A proposta para o concurso Ref_Num_00011 foi submetida com sucesso.'
	);
	await expect(page.locator('#companyName')).toHaveCount(0);
});

test('PTP tender detail: a 10-file bid is sent file by file (R-20)', async ({ page }) => {
	await page.goto(detailPath(TEN_DOC_TENDER_ID));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.getByRole('heading', { name: 'Concurso de Teste 03' })).toBeVisible();
	await expect(page.locator('.ptp-doc-item')).toHaveCount(10);
	await page.getByRole('button', { name: 'Submeter Proposta' }).click();
	await page.locator('#companyName').fill('Empresa de Teste Lda');
	await page.locator('#companyVat').fill('509442013');
	await page.locator('#contactName').fill('Pedro Isidoro');
	await page.locator('#contactEmail').fill(TEST_EMAIL);
	await page.locator('#bidPrice').fill('2500');
	await page.locator('#technicalProposal').fill('Proposta técnica com dez documentos obrigatórios.');
	const inputs = page.locator('input[type="file"]');
	await expect(inputs).toHaveCount(10);
	for (let index = 0; index < 10; index += 1) {
		await inputs.nth(index).setInputFiles({
			name: `anexo-${index + 1}.pdf`,
			mimeType: 'application/pdf',
			buffer: Buffer.from(`%PDF-1.4 anexo ${index + 1}`)
		});
	}
	await expect(page.locator('.ptp-upload__filename')).toHaveCount(10);
	await page.getByRole('button', { name: 'Finalizar e Submeter' }).click();
	await expect(page.locator('.ptp-success-panel')).toBeVisible();
	await expect(page.locator('.ptp-success-panel')).toContainText(
		'A proposta para o concurso Ref_Num_00003 foi submetida com sucesso.'
	);
});

test('PTP tender detail: bid form is absent for expired and non-published tenders and direct POST is rejected', async ({
	page
}) => {
	await page.goto(detailPath(EXPIRED_TENDER_ID));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.getByRole('heading', { name: 'Concurso de Teste 07' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Submeter Proposta' })).toHaveCount(0);
	await expect(page.locator('.ptp-bid-form')).toHaveCount(0);

	const url = page.url();
	const response = await page.evaluate(
		async ({ target, email }) => {
			const form = new FormData();
			form.set('companyName', 'Empresa de Teste Lda');
			form.set('companyVat', '509442013');
			form.set('contactName', 'Pedro Isidoro');
			form.set('contactEmail', email);
			form.set('bidPrice', '100');
			form.set('technicalProposal', 'Tentativa direta a concurso expirado.');
			const res = await fetch(target, { method: 'POST', body: form });
			return { status: res.status, text: await res.text() };
		},
		{ target: url, email: TEST_EMAIL }
	);
	expect(response.status).toBe(409);
	expect(response.text).toContain('Este concurso já não aceita propostas.');
	expect(response.text).not.toContain('Submissão Concluída');

	await page.goto(detailPath(NON_PUBLISHED_TENDER_ID));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.locator('.ptp-detail-hero .ptp-tag')).toHaveText('Em Análise');
	await expect(page.getByRole('button', { name: 'Submeter Proposta' })).toHaveCount(0);
});

test('PTP tender detail: mobile layout stacks fields and upload rows', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(detailPath(OPEN_TENDER_ID));
	await page.waitForSelector('html[data-landing-hydrated="true"]');
	await expect(page.getByRole('heading', { name: 'Concurso de Teste 11' })).toBeVisible();
	await page.getByRole('button', { name: 'Submeter Proposta' }).click();
	await expect(page.locator('#companyName')).toBeVisible();
	await expect(page.locator('.ptp-attachment-row')).toHaveCount(2);
	const columns = await page
		.locator('.ptp-form-grid')
		.evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
	expect(columns).toBe(1);
});

test('PTP tender detail: legacy PTP_TENDER URL 301s to the nested clean path', async ({ request }) => {
	const response = await request.get(
		`/LandingPage?OrganizationId=${GUID}&ScreenName=PTP_TENDER&ItemId=${OPEN_TENDER_ID}`,
		{ maxRedirects: 0 }
	);
	expect(response.status()).toBe(301);
	expect(response.headers()['location']).toBe(detailPath(OPEN_TENDER_ID));
});
