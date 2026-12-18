<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Clock, MapPin, X } from '@lucide/svelte';
	import type { Calendar } from '@fullcalendar/core';
	import type { PageProps } from './$types';
	import AssociationFilter from '#lib/components/AssociationFilter.svelte';
	import {
		activityInMonth,
		buildAssociations,
		currentMonthInLisbon,
		filterActivitiesByAssociations,
		formatCalendarDateRange,
		generateAssociationColors,
		isSameCalendarDate,
		monthWindow,
		type CalendarActivity
	} from '#lib/calendar-utils.js';

	let { data }: PageProps = $props();

	let activities = $state<CalendarActivity[]>(untrack(() => data.activities ?? []));
	let selectedPlanIds = $state<string[]>([]);
	let selectedActivity = $state<CalendarActivity | null>(null);
	let calendarEl = $state<HTMLDivElement | undefined>();
	let calendarReady = $state(false);
	let loading = $state(false);
	let loadError = $state(false);

	let calendar: Calendar | null = null;
	let loadedYear = $state(untrack(() => data.initialYear));
	let loadedMonth = $state(untrack(() => data.initialMonth));
	let requestSeq = 0;

	// The month grid also fetches the neighbouring days, so the dropdown stays scoped to the
	// displayed month: only plans in a published status, with activities in that month.
	const monthActivities = $derived(
		activities.filter((activity) => activityInMonth(activity, loadedYear, loadedMonth))
	);
	const associations = $derived(
		buildAssociations(monthActivities, data.publishedStatusGuids)
	);
	const visibleActivities = $derived(
		filterActivitiesByAssociations(activities, selectedPlanIds)
	);
	const calendarEvents = $derived(
		visibleActivities.map((activity) => {
			const colors = generateAssociationColors(activity.associationName);
			return {
				id: activity.id,
				title: activity.activityTitle,
				start: activity.plannedStartDate,
				end: activity.plannedEndDate,
				allDay: isSameCalendarDate(activity.plannedStartDate, activity.plannedEndDate),
				editable: false,
				backgroundColor: colors.backgroundColor,
				borderColor: '#ffffff',
				textColor: colors.textColor,
				extendedProps: { activity }
			};
		})
	);

	async function fetchMonth(year: number, monthIndex: number) {
		const seq = ++requestSeq;
		loading = true;
		loadError = false;
		const { startDate, endDate } = monthWindow(year, monthIndex);
		try {
			const response = await fetch(
				`/movimento-associativo/${data.guid}/calendario-actividades/atividades?start=${startDate}&end=${endDate}`,
				{ headers: { Accept: 'application/json' } }
			);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const payload = (await response.json()) as { activities?: CalendarActivity[] };
			if (seq !== requestSeq) return;
			const next = Array.isArray(payload.activities) ? payload.activities : [];
			activities = next;
			loadedYear = year;
			loadedMonth = monthIndex;
			const available = new Set(next.map((activity) => activity.planId));
			selectedPlanIds = selectedPlanIds.filter((id) => available.has(id));
			selectedActivity = null;
		} catch {
			if (seq === requestSeq) loadError = true;
		} finally {
			if (seq === requestSeq) loading = false;
		}
	}

	function onDatesSet(arg: { view: { calendar: { getDate: () => Date } } }) {
		// view.currentStart is the first visible grid cell (often in the previous month);
		// the calendar's own anchor date is the month actually being displayed.
		const { year, monthIndex } = currentMonthInLisbon(arg.view.calendar.getDate());
		if (year === loadedYear && monthIndex === loadedMonth) {
			requestSeq += 1;
			loading = false;
			return;
		}
		void fetchMonth(year, monthIndex);
	}

	onMount(() => {
		document.documentElement.dataset.landingHydrated = 'true';
		let destroyed = false;

		void (async () => {
			const [{ Calendar: FullCalendar }, { default: dayGridPlugin }, { default: timeGridPlugin }, { default: ptLocale }] =
				await Promise.all([
					import('@fullcalendar/core'),
					import('@fullcalendar/daygrid'),
					import('@fullcalendar/timegrid'),
					import('@fullcalendar/core/locales/pt')
				]);
			if (destroyed || !calendarEl) return;

			const initialDate = `${data.initialYear}-${String(data.initialMonth + 1).padStart(2, '0')}-01`;
			calendar = new FullCalendar(calendarEl, {
				plugins: [dayGridPlugin, timeGridPlugin],
				locale: ptLocale,
				initialView: 'dayGridMonth',
				initialDate,
				firstDay: 0,
				timeZone: 'Europe/Lisbon',
				headerToolbar: { left: 'prev', center: 'title', right: 'next' },
				buttonText: { prev: 'Anterior', next: 'Seguinte', today: 'Hoje' },
				height: 'auto',
				contentHeight: 'auto',
				aspectRatio: 2,
				dayMaxEvents: true,
				editable: false,
				eventStartEditable: false,
				eventDurationEditable: false,
				selectable: false,
				displayEventTime: false,
				eventClick: (info) => {
					const activity = info.event.extendedProps?.activity as CalendarActivity | undefined;
					if (activity) selectedActivity = activity;
					info.jsEvent.preventDefault();
				},
				datesSet: onDatesSet
			});
			calendar.render();
			calendarReady = true;
			document.documentElement.dataset.calendarReady = 'true';
		})();

		return () => {
			destroyed = true;
			calendar?.destroy();
			calendar = null;
			calendarReady = false;
			delete document.documentElement.dataset.calendarReady;
		};
	});

	$effect(() => {
		const events = calendarEvents;
		if (!calendarReady || !calendar) return;
		calendar.removeAllEvents();
		calendar.addEventSource(events);
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		const onKeydown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') selectedActivity = null;
		};
		window.addEventListener('keydown', onKeydown);
		return () => window.removeEventListener('keydown', onKeydown);
	});
</script>

<svelte:head>
	<title>Calendário de Atividades</title>
</svelte:head>

<div class="site-shell calendar-page">
	<header class="header">
		<div class="header-content">
			<h1 class="heading2">{data.organizationName.toLocaleUpperCase('pt-PT')}</h1>
			<p class="header-label">Consulte o planeamento estratégico das associações locais.</p>
		</div>
	</header>

	<main class="main-content" id="main">
		<img class="image-banner calendar-banner" src="/images/pama-calendar-banner.jpg" alt="" />

		<div class="form-card calendar-card">
			<div class="calendar-filter">
				<AssociationFilter
					options={associations}
					selectedIds={selectedPlanIds}
					onChange={(ids) => (selectedPlanIds = ids)}
					disabled={loading}
				/>
			</div>

			{#if loadError}
				<p class="form-alert" role="alert">
					Não foi possível carregar as atividades. Tente novamente mais tarde.
				</p>
			{/if}

			<div class="calendar-shell" class:is-loading={loading} aria-busy={loading}>
				<div bind:this={calendarEl} class="calendar-host"></div>
			</div>
		</div>
	</main>
</div>

{#if selectedActivity}
	<div
		class="calendar-popup-layer"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) selectedActivity = null;
		}}
	>
		<div
			class="calendar-popup popup-dialog"
			role="dialog"
			aria-modal="true"
			aria-labelledby="calendar-popup-title"
		>
			<div class="popup-header">
				<span class="popup-header-title" id="calendar-popup-title">
					{selectedActivity.associationName}
				</span>
				<button
					type="button"
					class="close-popup-button close-popup-icon"
					aria-label="Fechar detalhes da atividade"
					onclick={() => (selectedActivity = null)}
				>
					<X size={20} aria-hidden="true" />
				</button>
			</div>
			<h2 class="tooltip-title">{selectedActivity.activityTitle}</h2>
			<p class="tooltip-row">
				<Clock size={14} class="tooltip-detail-icon" aria-hidden="true" />
				<span>
					{formatCalendarDateRange(
						selectedActivity.plannedStartDate,
						selectedActivity.plannedEndDate
					)}
				</span>
			</p>
			<p class="tooltip-row">
				<MapPin size={14} class="tooltip-detail-icon" aria-hidden="true" />
				<span>{selectedActivity.location}</span>
			</p>
			<hr class="tooltip-separator" />
			<p class="tooltip-desc">{selectedActivity.description}</p>
		</div>
	</div>
{/if}
