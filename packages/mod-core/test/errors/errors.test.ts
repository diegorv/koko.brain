import { describe, expect, it } from 'vitest';

import { errorMessage, writeFailureText } from '@kokobrain/mod-core/errors';

describe('errorMessage', () => {
	it('reads the message of an Error or an error-like object', () => {
		expect(errorMessage(new Error('boom'))).toBe('boom');
		expect(errorMessage({ message: 'boom' })).toBe('boom');
	});

	it('stringifies a rejection that is not an Error', () => {
		expect(errorMessage('read failed')).toBe('read failed');
		expect(errorMessage(undefined)).toBe('undefined');
		expect(errorMessage({ message: 5 })).toBe('[object Object]');
	});
});

describe('writeFailureText', () => {
	it('says a refusal in words', () => {
		const err = Object.assign(new Error('Frontmatter write comments: /vault/a.md'), { reason: 'comments' });
		expect(writeFailureText(err)).toBe("The note's frontmatter has comments; it cannot be rewritten without losing them");
	});

	it('is null for save-failed, which the editor already toasted', () => {
		expect(writeFailureText(Object.assign(new Error('x'), { reason: 'save-failed' }))).toBeNull();
	});

	it('falls back to the message of an unknown reason or a plain error', () => {
		expect(writeFailureText(Object.assign(new Error('odd'), { reason: 'new-reason' }))).toBe('odd');
		expect(writeFailureText(new Error('boom'))).toBe('boom');
	});

	it('reads a string rejection from Tauri', () => {
		expect(writeFailureText('read failed')).toBe('read failed');
	});
});
