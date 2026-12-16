import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';

if (!existsSync('.dev.vars')) {
	writeFileSync(
		'.dev.vars',
		[
			'APP_ENV=development',
			'CREATIO_MODE=fixture',
			'TURNSTILE_BYPASS=true',
			'TURNSTILE_SITE_KEY=',
			'TURNSTILE_SECRET_KEY=',
			''
		].join('\n'),
		{ mode: 0o600 }
	);
	chmodSync('.dev.vars', 0o600);
	console.log('Created local-only .dev.vars (fixture mode). No remote resources were accessed.');
} else {
	// Preserve existing settings and real credentials.
	readFileSync('.dev.vars', 'utf8');
	console.log('Preserved existing .dev.vars.');
}
