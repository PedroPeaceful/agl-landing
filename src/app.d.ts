import type { Config } from '#lib/server/config.js';
import type { CreatioGateway } from '#lib/server/creatio/index.js';

declare global {
	namespace App {
		interface Locals {
			config: Config;
			creatio: CreatioGateway;
		}
	}
}

export {};
