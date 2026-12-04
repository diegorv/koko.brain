// Appends a timestamped line to today's daily note.

import type { Mod } from '@kokobrain/mod-core/unstable';

import { logToToday } from './log-to-today';

export default {
	onload(ctx) {
		ctx.addAction({
			id: 'log',
			title: 'Log to today',
			description: 'Appends "- HH:mm text" to today\'s daily note',
			input: { placeholder: 'What happened?' },
			run: (input, run) => logToToday(ctx, input, run),
		});
		ctx.labs.place('log', { palette: true });

		ctx.addRailButton({ id: 'main', title: 'Daily log', icon: 'lucide:notebook-pen', actions: ['log'] });
	},
} satisfies Mod;
