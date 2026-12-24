<script lang="ts">
	import { Check, ChevronDown, X } from '@lucide/svelte';
	import { tick } from 'svelte';
	import { associationFilterLabel, type AssociationOption } from '#lib/calendar-utils.js';

	let {
		options,
		selectedIds,
		onChange,
		disabled = false,
		language = 'pt-PT'
	}: {
		options: AssociationOption[];
		selectedIds: string[];
		onChange: (ids: string[]) => void;
		disabled?: boolean;
		language?: string;
	} = $props();

	let root = $state<HTMLDivElement | undefined>();
	let searchInput = $state<HTMLInputElement | undefined>();
	let open = $state(false);
	let query = $state('');

	const selectedOptions = $derived(
		options.filter((option) => selectedIds.includes(option.associationName))
	);

	// One association may own several plans; the label counts associations, not plans.
	const associationCount = $derived(
		new Set(options.map((option) => option.associationName)).size
	);
	const allLabel = $derived(associationFilterLabel(associationCount, language));

	function normalize(value: string) {
		return value
			.normalize('NFD')
			.replace(/\p{Diacritic}/gu, '')
			.toLowerCase();
	}

	const filteredOptions = $derived.by(() => {
		const term = normalize(query.trim());
		if (!term) return options;
		return options.filter((option) => normalize(option.associationName).includes(term));
	});

	function toggleOpen() {
		if (disabled) return;
		open = !open;
		if (open) query = '';
		else query = '';
	}

	function close() {
		open = false;
	}

	function toggle(associationName: string) {
		if (selectedIds.includes(associationName))
			onChange(selectedIds.filter((name) => name !== associationName));
		else onChange([...selectedIds, associationName]);
	}

	function removeOption(associationName: string) {
		onChange(selectedIds.filter((name) => name !== associationName));
	}

	function onTriggerKeydown(event: KeyboardEvent) {
		if (disabled) return;
		if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			toggleOpen();
		} else if (event.key === 'Escape') {
			close();
		}
	}

	$effect(() => {
		if (typeof window === 'undefined') return;
		const listen = (event: MouseEvent) => {
			if (!open) return;
			const target = event.target as Node | null;
			if (root && target && !root.contains(target)) close();
		};
		window.addEventListener('click', listen);
		return () => window.removeEventListener('click', listen);
	});

	$effect(() => {
		if (!open) return;
		void tick().then(() => searchInput?.focus());
	});
</script>

<div class="assoc-filter" bind:this={root}>
	<div
		class="assoc-trigger form-control"
		class:is-open={open}
		class:is-disabled={disabled}
		role="combobox"
		tabindex={disabled ? -1 : 0}
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls="associations-listbox"
		aria-label="Filtrar por associação"
		onclick={toggleOpen}
		onkeydown={onTriggerKeydown}
	>
		<div class="assoc-value">
			{#if selectedOptions.length === 0}
				<span class="assoc-placeholder">{allLabel}</span>
			{:else}
				{#each selectedOptions as option (option.associationName)}
					<span class="assoc-chip">
						{option.associationName}
						<button
							type="button"
							class="assoc-chip-remove"
							aria-label={`Remover ${option.associationName}`}
							onclick={(event) => {
								event.stopPropagation();
								removeOption(option.associationName);
							}}
						>
							<X size={12} aria-hidden="true" />
						</button>
					</span>
				{/each}
			{/if}
		</div>
		<ChevronDown size={18} class="assoc-chevron" aria-hidden="true" />
	</div>

	{#if open}
		<div class="assoc-menu">
			<input
				bind:this={searchInput}
				class="assoc-search"
				type="search"
				placeholder="Pesquisar associações..."
				aria-label="Pesquisar associações"
				bind:value={query}
				onkeydown={(event) => {
					if (event.key === 'Escape') {
						event.stopPropagation();
						close();
					}
				}}
			/>
			<ul
				class="assoc-options"
				id="associations-listbox"
				role="listbox"
				aria-multiselectable="true"
				aria-label="Associações"
			>
				{#if filteredOptions.length === 0}
					<li class="assoc-empty">Sem associações</li>
				{/if}
				{#each filteredOptions as option (option.associationName)}
					{@const selected = selectedIds.includes(option.associationName)}
					<li role="option" aria-selected={selected}>
						<button
							type="button"
							class="assoc-option"
							class:is-selected={selected}
							onclick={() => toggle(option.associationName)}
						>
							<span class="assoc-check" aria-hidden="true">
								{#if selected}<Check size={14} />{/if}
							</span>
							<span>{option.associationName}</span>
						</button>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
