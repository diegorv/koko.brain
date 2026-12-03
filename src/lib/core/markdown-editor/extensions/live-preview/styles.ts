import { Decoration, EditorView, GutterMarker } from '@codemirror/view';

import { MONO_FONT_STACK } from '#lib/utils/font-stacks.js';

/**
 * Hides markdown syntax (`#`, `>`, `**`, link brackets, `%%comments%%`, …) off
 * the revealed lines. A replace removes the text from the DOM, so the swap is
 * instant and the line never changes width while CodeMirror measures it.
 * Ranges must stay within one line (the inline pipeline is a ViewPlugin).
 */
export const hiddenSyntaxDeco = Decoration.replace({});

/** Dims block syntax on a revealed line; pairs with `hiddenSyntaxDeco`. */
export const revealedBlockSyntaxDeco = Decoration.mark({ class: 'cm-formatting-block' });

export const linkTextDeco = Decoration.mark({ class: 'cm-lp-link' });
export const blockquoteLineDeco = Decoration.line({ class: 'cm-lp-blockquote' });
export const wikilinkTextDeco = Decoration.mark({ class: 'cm-lp-wikilink' });
export const highlightTextDeco = Decoration.mark({ class: 'cm-lp-highlight' });
/** Pill on a body `#tag` (`#` included); the same style for every tag. */
export const tagDeco = Decoration.mark({ class: 'cm-lp-tag' });
export const footnoteRefDeco = Decoration.mark({ class: 'cm-lp-footnote-ref' });
export const footnoteDefMarkerDeco = Decoration.mark({ class: 'cm-lp-footnote-def-marker' });
export const hiddenLineDeco = Decoration.line({ class: 'cm-lp-hidden-line' });

/*
 * Text inside a note is sized in em so the editor font setting scales all of
 * it: blocks (code, embeds, collections, QueryJS, meta-bind controls) are
 * 0.85em of the body and their children are em of the block. px is left only
 * on the glyph-only table controls, whose box is fixed.
 */

/**
 * Code text size, relative to the body. The widget's `pre` and the revealed
 * source lines share it, so entering or leaving a code block changes no size.
 */
export const CODE_BLOCK_FONT_SIZE = '0.85em';
/** Table text size, relative to the body; shared by the widget and the revealed source lines. */
export const TABLE_FONT_SIZE = '0.9em';
/**
 * Every line of a revealed code block. A line decoration, never a mark: a
 * `font-size` mark caused the editor freeze fixed in `b4aa9028`.
 */
export const codeBlockLineDeco = Decoration.line({ class: 'cm-lp-codeblock-line' });
/** Every line of a revealed table; a line decoration for the same reason as `codeBlockLineDeco`. */
export const tableLineDeco = Decoration.line({ class: 'cm-lp-table-line' });

/** GutterMarker that hides gutter elements (line numbers, fold markers) for collapsed lines */
class HiddenGutterMarker extends GutterMarker {
	elementClass = 'cm-lp-hidden-line';
}

/** Singleton gutter marker for hiding gutter elements on collapsed lines */
export const hiddenGutterMarker = new HiddenGutterMarker();

export const headingLineDeco: Record<number, Decoration> = {
	1: Decoration.line({ class: 'cm-lp-h1' }),
	2: Decoration.line({ class: 'cm-lp-h2' }),
	3: Decoration.line({ class: 'cm-lp-h3' }),
	4: Decoration.line({ class: 'cm-lp-h4' }),
	5: Decoration.line({ class: 'cm-lp-h5' }),
	6: Decoration.line({ class: 'cm-lp-h6' }),
};

/**
 * Live preview paints no cursor-line fill: the cursor lands on the blank line
 * after the hidden frontmatter when a note opens, and the fill showed as an
 * empty slab above the title. `highlightActiveLine()` stays installed because
 * E2E specs locate the cursor line by its `cm-activeLine` class. `!important`
 * beats both the app theme (`setup/editor-theme.ts`), which source mode keeps,
 * and CodeMirror's own base-theme fill.
 *
 * An `EditorView.theme`, not part of `livePreviewStyles`: a base theme's rules
 * are scoped to a class every editor carries and stay in the document once
 * mounted, so there this rule would also clear the fill in source mode.
 *
 * The blockquote and callout lines get their tint back here: the cleared fill
 * would otherwise also clear their own `background` (set below in
 * `livePreviewStyles`), leaving an untinted stripe in the box. Excluding them
 * with `:not(...)` is not enough, because the app theme's fill would then win
 * over the base-theme tint again. Keep these values in step with those rules.
 */
export const livePreviewActiveLineTheme = EditorView.theme({
	'.cm-activeLine': {
		backgroundColor: 'transparent !important',
	},
	'.cm-activeLine.cm-lp-blockquote': {
		backgroundColor: 'var(--lp-blockquote-bg) !important',
	},
	'.cm-activeLine.cm-lp-blockquote-2': {
		backgroundColor: 'var(--lp-blockquote-bg2) !important',
	},
	'.cm-activeLine.cm-lp-blockquote-3': {
		backgroundColor: 'var(--lp-blockquote-bg3) !important',
	},
	'.cm-activeLine.cm-lp-callout': {
		backgroundColor: 'color-mix(in srgb, var(--callout-note) 7%, transparent) !important',
	},
});

export const livePreviewStyles = EditorView.baseTheme({
	/**
	 * Revealed block syntax (`#`, `>`, setext underline, callout marker) on a
	 * line the selection touches. Static on purpose: hidden syntax is a
	 * `hiddenSyntaxDeco` replace, and animating glyph width broke vertical
	 * cursor motion (ADR 0008, 2026-10-29 amendment).
	 */
	'.cm-formatting-block': {
		opacity: '0.6',
	},

	/* ── CSS-based mark replacements (no widgets, no reflow) ── */

	/** Horizontal rule text (---, ***, ___) — hidden, line shows border instead */
	'.cm-formatting-hr': {
		fontSize: '0',
		opacity: '0',
		overflow: 'hidden',
		display: 'inline-block',
		width: '0',
		height: '0',
	},
	/** Horizontal rule line decoration — visual hr via border */
	'.cm-lp-hr-line': {
		borderBottom: '1px solid var(--lp-hr-border)',
		lineHeight: '0.5em',
	},
	/** Task list marker (- before checkbox) — hidden so only checkbox shows */
	'.cm-formatting-task-marker': {
		fontSize: '0',
	},
	/** Unordered list marker (-, *, +) — replaced by UnorderedListMarkerWidget */
	/** Hard break (\\, trailing spaces) — hidden, ↵ shown via ::after */
	'.cm-formatting-hard-break': {
		fontSize: '0',
	},
	'.cm-formatting-hard-break::after': {
		content: '"↵"',
		fontSize: '0.85rem',
		opacity: '0.5',
		color: 'var(--lp-hard-break, var(--syntax-meta, #6c7086))',
	},
	'.cm-lp-link': {
		color: 'var(--lp-link)',
		textDecoration: 'underline',
		textDecorationColor: 'var(--lp-link-decoration)',
		cursor: 'pointer',
	},
	'.cm-lp-link-ref-def': {
		opacity: '0.5',
		fontSize: '0.85em',
	},
	'.cm-lp-link:hover': {
		textDecorationColor: 'var(--lp-link)',
	},
	'.cm-lp-wikilink': {
		color: 'var(--lp-wikilink)',
		textDecoration: 'underline',
		textDecorationColor: 'var(--lp-wikilink-decoration)',
		cursor: 'pointer',
	},
	'.cm-lp-wikilink span': {
		color: 'inherit !important',
	},
	'.cm-lp-wikilink:hover': {
		textDecorationColor: 'var(--lp-wikilink)',
	},
	'.cm-lp-bold': {
		fontWeight: 'bold',
	},
	'.cm-lp-h1': {
		fontSize: 'var(--heading-h1-font-size, 2.058em)',
		fontWeight: 'var(--heading-h1-font-weight, bold)',
		lineHeight: 'var(--heading-h1-line-height, 1.4)',
		letterSpacing: 'var(--heading-h1-letter-spacing, -0.02em)',
		color: 'var(--syntax-heading1)',
		paddingTop: 'var(--heading-h1-space-above, 0.6em)',
	},
	'.cm-lp-h2': {
		fontSize: 'var(--heading-h2-font-size, 1.618em)',
		fontWeight: 'var(--heading-h2-font-weight, bold)',
		lineHeight: 'var(--heading-h2-line-height, 1.4)',
		letterSpacing: 'var(--heading-h2-letter-spacing, -0.015em)',
		color: 'var(--syntax-heading2)',
		paddingTop: 'var(--heading-h2-space-above, 0.5em)',
	},
	'.cm-lp-h3': {
		fontSize: 'var(--heading-h3-font-size, 1.272em)',
		fontWeight: 'var(--heading-h3-font-weight, bold)',
		lineHeight: 'var(--heading-h3-line-height, 1.4)',
		letterSpacing: 'var(--heading-h3-letter-spacing, -0.01em)',
		color: 'var(--syntax-heading3)',
		paddingTop: 'var(--heading-h3-space-above, 0.4em)',
	},
	'.cm-lp-h4': {
		fontSize: 'var(--heading-h4-font-size, 1.125em)',
		fontWeight: 'var(--heading-h4-font-weight, bold)',
		lineHeight: 'var(--heading-h4-line-height, inherit)',
		letterSpacing: 'var(--heading-h4-letter-spacing, 0em)',
		color: 'var(--syntax-heading4)',
	},
	'.cm-lp-h5': {
		fontSize: 'var(--heading-h5-font-size, 1em)',
		fontWeight: 'var(--heading-h5-font-weight, bold)',
		lineHeight: 'var(--heading-h5-line-height, inherit)',
		letterSpacing: 'var(--heading-h5-letter-spacing, 0em)',
		color: 'var(--syntax-heading5)',
	},
	'.cm-lp-h6': {
		fontSize: 'var(--heading-h6-font-size, 0.9em)',
		fontWeight: 'var(--heading-h6-font-weight, 600)',
		lineHeight: 'var(--heading-h6-line-height, inherit)',
		letterSpacing: 'var(--heading-h6-letter-spacing, 0em)',
		color: 'var(--syntax-heading6)',
	},
	'.cm-lp-italic': {
		fontStyle: 'italic',
	},
	'.cm-lp-blockquote': {
		borderLeft: '3px solid var(--lp-blockquote-border)',
		paddingLeft: '8px',
		background: 'var(--lp-blockquote-bg)',
	},
	'.cm-lp-blockquote-2': {
		borderLeft: '3px solid var(--lp-blockquote-border)',
		paddingLeft: '16px',
		background: 'var(--lp-blockquote-bg2)',
	},
	'.cm-lp-blockquote-3': {
		borderLeft: '3px solid var(--lp-blockquote-border)',
		paddingLeft: '24px',
		background: 'var(--lp-blockquote-bg3)',
	},
	'.cm-lp-task-checkbox': {
		appearance: 'none',
		width: '18px',
		height: '18px',
		border: '2px solid var(--lp-task-border)',
		borderRadius: 'var(--radius-xs)',
		backgroundColor: 'transparent',
		cursor: 'pointer',
		verticalAlign: 'middle',
		marginRight: '6px',
		position: 'relative',
		transition: 'all 0.15s ease',
	},
	'.cm-lp-task-checkbox:hover': {
		borderColor: 'var(--lp-task-hover)',
	},
	'.cm-lp-task-checkbox:checked': {
		backgroundColor: 'var(--lp-task-checked)',
		borderColor: 'var(--lp-task-checked)',
	},
	'.cm-lp-task-checkbox:checked::after': {
		content: '""',
		position: 'absolute',
		left: '4px',
		top: '1px',
		width: '5px',
		height: '9px',
		border: 'solid var(--lp-task-checkmark)',
		borderWidth: '0 2px 2px 0',
		transform: 'rotate(45deg)',
	},
	'.cm-lp-strikethrough': {
		textDecoration: 'line-through',
	},
	'.cm-lp-highlight': {
		backgroundColor: 'var(--lp-highlight-bg)',
		borderRadius: 'var(--radius-xs)',
	},
	'.cm-lp-tag': {
		// Derived from the editor colors, not --accent: in the default dark theme
		// --accent is the hover shade, almost the editor background, so a pill
		// on it could not be seen.
		backgroundColor: 'color-mix(in oklab, var(--primary) 20%, var(--editor-bg))',
		color: 'color-mix(in oklab, var(--primary) 70%, var(--editor-fg))',
		borderRadius: 'var(--radius-xs)',
		padding: '0 3px',
	},
	'.cm-lp-ol-marker': {
		display: 'inline-block',
		color: 'var(--lp-ol-marker)',
		fontWeight: '600',
		minWidth: '1.5em',
		textAlign: 'right',
		marginRight: '6px',
		fontSize: '0.95em',
	},
	'.cm-lp-ul-marker': {
		display: 'inline-block',
		color: 'var(--lp-ul-marker, var(--lp-ol-marker))',
		fontWeight: '600',
		minWidth: '1.5em',
		textAlign: 'center',
		marginRight: '6px',
		fontSize: '0.95em',
	},
	'.cm-lp-code': {
		fontFamily: MONO_FONT_STACK,
		backgroundColor: 'var(--lp-code-bg)',
		padding: '1px 4px',
		borderRadius: 'var(--radius-xs)',
	},
	'.cm-lp-image-wrapper': {
		display: 'block',
		padding: '4px 0',
	},
	/* Placed after the wrapper rule, whose padding it overrides */
	'.cm-lp-image-missing': {
		padding: '8px 12px',
		border: '1px dashed var(--lp-embed-error)',
		borderRadius: 'var(--radius-xs)',
		color: 'var(--muted-foreground)',
		fontSize: '0.9em',
	},
	'.cm-lp-image': {
		maxWidth: '100%',
		borderRadius: 'var(--radius-xs)',
	},
	'.cm-lp-audio-wrapper, .cm-lp-video-wrapper': {
		display: 'block',
		padding: '4px 0',
	},
	/* Audio fills the line, video only caps its width — the two are not interchangeable */
	'.cm-lp-audio': {
		width: '100%',
		borderRadius: 'var(--radius-xs)',
	},
	'.cm-lp-video': {
		maxWidth: '100%',
		borderRadius: 'var(--radius-xs)',
	},
	'.cm-lp-codeblock': {
		display: 'block',
		backgroundColor: 'var(--lp-codeblock-bg)',
		borderRadius: 'var(--radius-md)',
		border: '1px solid var(--lp-codeblock-border)',
		overflow: 'hidden',
		margin: '2px 0',
	},
	'.cm-lp-codeblock-header': {
		display: 'flex',
		alignItems: 'center',
		justifyContent: 'space-between',
		padding: '4px 12px',
		borderBottom: '1px solid var(--lp-codeblock-border)',
		backgroundColor: 'var(--lp-codeblock-header-bg)',
	},
	'.cm-lp-codeblock-lang': {
		fontSize: '0.7em',
		color: 'var(--lp-codeblock-lang)',
		fontFamily: MONO_FONT_STACK,
		textTransform: 'lowercase',
	},
	'.cm-lp-codeblock-copy': {
		fontSize: '0.7em',
		color: 'var(--lp-codeblock-copy)',
		backgroundColor: 'transparent',
		border: 'none',
		cursor: 'pointer',
		padding: '2px 6px',
		borderRadius: 'var(--radius-md)',
		opacity: '0',
		transition: 'opacity 0.15s ease, background-color 0.15s ease',
	},
	'.cm-lp-codeblock:hover .cm-lp-codeblock-copy': {
		opacity: '1',
	},
	'.cm-lp-codeblock-copy:hover': {
		backgroundColor: 'var(--lp-codeblock-copy-hover)',
	},
	'.cm-lp-codeblock-pre': {
		margin: '0',
		padding: '10px 12px',
		overflow: 'auto',
		fontFamily: MONO_FONT_STACK,
		fontSize: CODE_BLOCK_FONT_SIZE,
		lineHeight: '1.5',
		color: 'var(--lp-codeblock-text)',
	},
	'.cm-lp-codeblock-line': {
		fontSize: CODE_BLOCK_FONT_SIZE,
	},
	'.cm-lp-codeblock-pre code': {
		fontFamily: 'inherit',
	},
	/* ── Syntax highlighting tokens (highlight.js classes) ── */
	'.cm-lp-codeblock .hljs-keyword': { color: 'var(--lp-syntax-keyword)' },
	'.cm-lp-codeblock .hljs-built_in': { color: 'var(--lp-syntax-builtin)' },
	'.cm-lp-codeblock .hljs-type': { color: 'var(--lp-syntax-type)' },
	'.cm-lp-codeblock .hljs-literal': { color: 'var(--lp-syntax-literal)' },
	'.cm-lp-codeblock .hljs-number': { color: 'var(--lp-syntax-number)' },
	'.cm-lp-codeblock .hljs-string': { color: 'var(--lp-syntax-string)' },
	'.cm-lp-codeblock .hljs-regexp': { color: 'var(--lp-syntax-string)' },
	'.cm-lp-codeblock .hljs-regex': { color: 'var(--lp-syntax-string)' },
	'.cm-lp-codeblock .hljs-character': { color: 'var(--lp-syntax-string)' },
	'.cm-lp-codeblock .hljs-symbol': { color: 'var(--lp-syntax-builtin)' },
	'.cm-lp-codeblock .hljs-title': { color: 'var(--lp-syntax-function)' },
	'.cm-lp-codeblock .hljs-title\\.function_': { color: 'var(--lp-syntax-function)' },
	'.cm-lp-codeblock .hljs-title\\.class_': { color: 'var(--lp-syntax-type)' },
	'.cm-lp-codeblock .hljs-params': { color: 'var(--lp-syntax-variable)' },
	'.cm-lp-codeblock .hljs-comment': { color: 'var(--lp-syntax-comment)', fontStyle: 'italic' },
	'.cm-lp-codeblock .hljs-doctag': { color: 'var(--lp-syntax-comment)' },
	'.cm-lp-codeblock .hljs-meta': { color: 'var(--lp-syntax-meta)' },
	'.cm-lp-codeblock .hljs-attr': { color: 'var(--lp-syntax-attr)' },
	'.cm-lp-codeblock .hljs-attribute': { color: 'var(--lp-syntax-attr)' },
	'.cm-lp-codeblock .hljs-variable': { color: 'var(--lp-syntax-variable)' },
	'.cm-lp-codeblock .hljs-property': { color: 'var(--lp-syntax-property)' },
	'.cm-lp-codeblock .hljs-selector-tag': { color: 'var(--lp-syntax-keyword)' },
	'.cm-lp-codeblock .hljs-selector-class': { color: 'var(--lp-syntax-type)' },
	'.cm-lp-codeblock .hljs-selector-id': { color: 'var(--lp-syntax-function)' },
	'.cm-lp-codeblock .hljs-tag': { color: 'var(--lp-syntax-tag)' },
	'.cm-lp-codeblock .hljs-name': { color: 'var(--lp-syntax-tag)' },
	'.cm-lp-codeblock .hljs-punctuation': { color: 'var(--lp-syntax-punctuation)' },
	'.cm-lp-codeblock .hljs-operator': { color: 'var(--lp-syntax-operator)' },
	'.cm-lp-table-wrapper': {
		position: 'relative',
		display: 'block',
		paddingRight: '24px',
		// Small on purpose: the widget band below the line already adds blank space.
		// The table's -4px bottom margin eats 4px of it; the rest holds the +row button.
		paddingBottom: '10px',
	},
	'.cm-lp-table-add': {
		position: 'absolute',
		display: 'flex',
		alignItems: 'center',
		justifyContent: 'center',
		appearance: 'none',
		background: 'var(--lp-table-add-bg, transparent)',
		border: '1px dashed var(--lp-table-border)',
		color: 'var(--lp-table-add-text, var(--syntax-meta, inherit))',
		fontSize: '14px',
		lineHeight: '1',
		cursor: 'pointer',
		opacity: '0',
		transition: 'opacity 0.15s ease, background 0.15s ease',
		padding: '0',
		userSelect: 'none',
	},
	'.cm-lp-table-wrapper:hover .cm-lp-table-add': {
		opacity: '0.6',
	},
	'.cm-lp-table-add:hover': {
		opacity: '1 !important',
		background: 'var(--lp-table-add-hover, var(--lp-table-alt))',
	},
	'.cm-lp-table-add-col': {
		top: '0',
		right: '0',
		bottom: '10px',
		width: '20px',
		borderLeft: 'none',
	},
	'.cm-lp-table-add-row': {
		left: '0',
		right: '24px',
		bottom: '0',
		height: '6px',
		fontSize: '6px',
		borderTop: 'none',
	},
	// Resets the editor's `overflow-wrap: anywhere` (CodeMirror line wrapping): it drops each
	// cell's min-content width to one letter, so the auto layout squeezes a short column until
	// its header stacks letter by letter. `break-word` still splits a token wider than the column.
	'.cm-lp-table': {
		width: '100%',
		borderCollapse: 'collapse',
		margin: '-4px 0',
		fontSize: TABLE_FONT_SIZE,
		overflowWrap: 'break-word',
		wordBreak: 'normal',
	},
	'.cm-lp-table-line': {
		fontSize: TABLE_FONT_SIZE,
	},
	'.cm-lp-table th, .cm-lp-table td': {
		border: '1px solid var(--lp-table-border)',
		padding: '4px 8px',
	},
	'.cm-lp-table th': {
		backgroundColor: 'var(--lp-table-header-bg)',
		fontWeight: '600',
	},
	'.cm-lp-table tr:nth-child(even)': {
		backgroundColor: 'var(--lp-table-alt)',
	},
	'.cm-lp-callout': {
		borderLeft: '3px solid var(--callout-note)',
		paddingLeft: '8px',
		background: 'color-mix(in srgb, var(--callout-note) 7%, transparent)',
	},
	/*
	 * Cancels the quote italics on callout bodies. `:where()` keeps it at the
	 * specificity of a bare `span`, so the single-class italic rules of the
	 * error spans (meta-bind, math, embed) still win inside a callout.
	 * The italic restore keys on `cm-lp-italic`, which exists only while the
	 * `markdownStyle` decorator is on (inline-extensions.ts); with it off,
	 * emphasis inside a callout renders upright.
	 */
	':where(.cm-lp-callout) span': {
		fontStyle: 'normal',
	},
	'.cm-lp-callout .cm-lp-italic, .cm-lp-callout .cm-lp-italic span': {
		fontStyle: 'italic',
	},
	'.cm-lp-callout-title': {
		fontWeight: '600',
	},
	'.cm-lp-callout-fold': {
		cursor: 'pointer',
		display: 'inline-block',
		width: '1.2em',
		textAlign: 'center',
		// The lowest resting opacity that keeps the chevron at 3:1 on the callout tint (styles.test.ts)
		opacity: '0.75',
		transition: 'opacity 0.15s ease',
		userSelect: 'none',
	},
	'.cm-lp-callout-fold:hover': {
		opacity: '1',
	},
	'.cm-lp-callout-type-switcher': {
		position: 'relative',
		display: 'inline-block',
		marginRight: '6px',
	},
	'.cm-lp-callout-type-label': {
		appearance: 'none',
		background: 'transparent',
		border: 'none',
		padding: '0 4px',
		font: 'inherit',
		// Full strength: the builder lifts each callout hue to 4.5:1 on the callout tint
		color: 'var(--cm-lp-callout-accent, inherit)',
		cursor: 'pointer',
		fontWeight: '500',
		textTransform: 'capitalize',
		borderRadius: 'var(--radius-xs)',
		transition: 'background-color 0.15s ease',
	},
	'.cm-lp-callout-type-label:hover': {
		background: 'var(--lp-table-alt, rgba(255,255,255,0.05))',
	},
	'.cm-lp-callout-type-popover': {
		position: 'absolute',
		top: '100%',
		left: '0',
		zIndex: '20',
		marginTop: '4px',
		display: 'flex',
		flexDirection: 'column',
		minWidth: '120px',
		maxHeight: '240px',
		overflowY: 'auto',
		padding: '4px',
		background: 'var(--popover)',
		color: 'var(--popover-foreground)',
		border: '1px solid var(--border)',
		borderRadius: 'var(--radius-md)',
		boxShadow: 'var(--shadow-md)',
	},
	'.cm-lp-callout-type-option': {
		appearance: 'none',
		background: 'transparent',
		border: 'none',
		textAlign: 'left',
		padding: '4px 8px',
		fontSize: '0.75em',
		color: 'inherit',
		cursor: 'pointer',
		borderRadius: 'var(--radius-sm)',
		fontFamily: 'inherit',
	},
	'.cm-lp-callout-type-option:hover': {
		background: 'var(--accent)',
		color: 'var(--accent-foreground)',
	},
	'.cm-lp-callout-type-option-current': {
		fontWeight: '600',
		opacity: '0.85',
	},
	'.cm-lp-footnote-ref': {
		fontSize: '0.75em',
		verticalAlign: 'super',
		color: 'var(--lp-footnote)',
		cursor: 'pointer',
	},
	'.cm-lp-footnote-def-marker': {
		color: 'var(--lp-footnote)',
		fontWeight: '600',
	},
	'.cm-lp-block-ref': {
		color: 'var(--lp-comment, var(--syntax-meta, #6c7086))',
		opacity: '0.5',
	},
	'.cm-lp-block-ref-hidden': {
		display: 'none',
	},
	'.cm-lp-inline-comment': {
		color: 'var(--lp-comment, var(--syntax-meta, #6c7086))',
		opacity: '0.5',
	},
	'.cm-lp-hidden-line': {
		display: 'none !important',
	},
	'.cm-lp-collection-block': {
		display: 'block',
		padding: '10px 14px',
		margin: '4px 0',
		backgroundColor: 'var(--lp-collection-bg)',
		borderRadius: 'var(--radius-md)',
		border: '1px solid var(--lp-collection-border)',
		fontSize: '0.85em',
		lineHeight: '1.5',
	},
	'.cm-lp-collection-header': {
		color: 'var(--lp-collection-header)',
		fontSize: '0.9em',
		fontWeight: '600',
		marginBottom: '8px',
		paddingBottom: '6px',
		borderBottom: '1px solid var(--lp-collection-header-border)',
	},
	// "1 of N views" after the header text: the block renders only the first view.
	'.cm-lp-collection-views-hint': {
		color: 'var(--lp-collection-null)',
		fontSize: '0.9em',
		fontWeight: '400',
		marginLeft: '8px',
	},
	// A text cell's inner span: max-width on the `td` is unreliable in auto table layout.
	'.cm-lp-collection-text': {
		display: 'block',
		maxWidth: '20em',
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		whiteSpace: 'nowrap',
	},
	'.cm-lp-collection-table': {
		width: '100%',
		borderCollapse: 'collapse',
		fontSize: '0.9em',
	},
	'.cm-lp-collection-table th, .cm-lp-collection-table td': {
		border: '1px solid var(--lp-collection-border)',
		padding: '4px 8px',
		textAlign: 'left',
	},
	'.cm-lp-collection-table th': {
		backgroundColor: 'var(--lp-collection-table-header-bg)',
		fontWeight: '600',
		color: 'var(--lp-collection-table-header-text)',
	},
	'.cm-lp-collection-table tr': {
		cursor: 'pointer',
	},
	'.cm-lp-collection-table tr:hover': {
		backgroundColor: 'var(--lp-collection-table-hover)',
	},
	'.cm-lp-collection-table tr:nth-child(even)': {
		backgroundColor: 'var(--lp-collection-table-alt)',
	},
	'.cm-lp-collection-null': {
		color: 'var(--lp-collection-null)',
	},
	'.cm-lp-collection-error': {
		color: 'var(--lp-collection-error)',
		fontSize: '0.9em',
		padding: '4px 0',
	},
	'.cm-lp-collection-loading': {
		color: 'var(--lp-collection-loading)',
		fontSize: '0.9em',
		padding: '4px 0',
	},
	'.cm-lp-collection-empty': {
		color: 'var(--lp-collection-empty)',
		fontSize: '0.9em',
		padding: '8px 0',
		textAlign: 'center',
	},
	'.cm-lp-collection-footer': {
		color: 'var(--lp-collection-empty)',
		fontSize: '0.85em',
		paddingTop: '6px',
	},
	'.cm-lp-embed': {
		display: 'block',
		padding: '8px 12px',
		margin: '2px 0',
		backgroundColor: 'var(--lp-embed-bg)',
		borderRadius: 'var(--radius-md)',
		border: '1px solid var(--lp-embed-border)',
		borderLeft: '3px solid var(--lp-embed-header)',
		fontSize: '0.85em',
	},
	'.cm-lp-embed:hover': {
		backgroundColor: 'var(--lp-embed-hover)',
	},
	'.cm-lp-embed-header': {
		display: 'flex',
		alignItems: 'center',
		gap: '6px',
		color: 'var(--lp-embed-header)',
		fontSize: '0.9em',
		fontWeight: '500',
		marginBottom: '6px',
		paddingBottom: '6px',
		borderBottom: '1px solid var(--lp-embed-border)',
		cursor: 'pointer',
	},
	'.cm-lp-embed-icon': {
		display: 'flex',
		alignItems: 'center',
		opacity: '0.7',
		flexShrink: '0',
	},
	'.cm-lp-embed-label': {
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		whiteSpace: 'nowrap',
	},
	'.cm-lp-embed-content': {
		color: 'var(--lp-embed-content)',
		fontSize: '1em',
		lineHeight: '1.6',
		whiteSpace: 'pre-wrap',
		wordBreak: 'break-word',
		maxHeight: '200px',
		overflowY: 'auto',
	},
	'.cm-lp-embed-error': {
		color: 'var(--lp-embed-error)',
		fontStyle: 'italic',
	},
	'.cm-lp-meta-bind-select': {
		display: 'inline-block',
		appearance: 'none',
		backgroundColor: 'var(--lp-meta-bind-select-bg)',
		color: 'var(--lp-meta-bind-select-text)',
		border: '1px solid var(--lp-meta-bind-select-border)',
		borderRadius: 'var(--radius-md)',
		padding: '2px 24px 2px 8px',
		fontSize: '0.85em',
		lineHeight: '1.4',
		cursor: 'pointer',
		outline: 'none',
		verticalAlign: 'middle',
		// Two half-filled squares form the caret; gradients, unlike an SVG data URI, can read var().
		backgroundImage: 'linear-gradient(45deg, transparent 50%, var(--lp-meta-bind-select-arrow) 50%), linear-gradient(135deg, var(--lp-meta-bind-select-arrow) 50%, transparent 50%)',
		backgroundRepeat: 'no-repeat',
		backgroundPosition: 'calc(100% - 12px) 50%, calc(100% - 8px) 50%',
		backgroundSize: '4px 4px, 4px 4px',
	},
	'.cm-lp-meta-bind-select:hover': {
		borderColor: 'var(--lp-meta-bind-select-hover)',
	},
	'.cm-lp-meta-bind-select:focus': {
		borderColor: 'var(--primary)',
		boxShadow: '0 0 0 1px color-mix(in oklab, var(--primary) 30%, transparent)',
	},
	'.cm-lp-meta-bind-button-container': {
		display: 'block',
		padding: '4px 0',
	},
	'.cm-lp-meta-bind-btn': {
		display: 'inline-flex',
		alignItems: 'center',
		gap: '6px',
		padding: '6px 16px',
		borderRadius: 'var(--radius-md)',
		fontSize: '0.85em',
		fontWeight: '500',
		cursor: 'pointer',
		border: '1px solid transparent',
		transition: 'all 0.15s ease',
		lineHeight: '1.4',
		outline: 'none',
	},
	'.cm-lp-meta-bind-btn:focus-visible': {
		boxShadow: '0 0 0 2px var(--ring)',
	},
	'.cm-lp-meta-bind-btn-default': {
		backgroundColor: 'var(--lp-meta-bind-btn-default-bg)',
		color: 'var(--lp-meta-bind-btn-default-text)',
		border: '1px solid var(--lp-meta-bind-btn-default-border)',
	},
	'.cm-lp-meta-bind-btn-default:hover': {
		backgroundColor: 'var(--lp-meta-bind-btn-default-hover)',
	},
	'.cm-lp-meta-bind-btn-primary': {
		backgroundColor: 'var(--lp-meta-bind-btn-primary-bg)',
		color: 'var(--lp-meta-bind-btn-primary-text)',
	},
	'.cm-lp-meta-bind-btn-primary:hover': {
		backgroundColor: 'var(--lp-meta-bind-btn-primary-hover)',
	},
	'.cm-lp-meta-bind-btn-destructive': {
		backgroundColor: 'var(--lp-meta-bind-btn-destructive-bg)',
		color: 'var(--lp-meta-bind-btn-destructive-text)',
	},
	'.cm-lp-meta-bind-btn-destructive:hover': {
		backgroundColor: 'var(--lp-meta-bind-btn-destructive-hover)',
	},
	'.cm-lp-meta-bind-btn-plain': {
		backgroundColor: 'transparent',
		color: 'var(--lp-meta-bind-btn-plain-text)',
	},
	'.cm-lp-meta-bind-btn-plain:hover': {
		backgroundColor: 'var(--lp-meta-bind-btn-plain-hover)',
	},
	'.cm-lp-meta-bind-button-error': {
		display: 'block',
		padding: '6px 12px',
		margin: '4px 0',
		color: 'var(--lp-meta-bind-error-text)',
		fontSize: '0.75em',
		fontStyle: 'italic',
		backgroundColor: 'var(--lp-meta-bind-error-bg)',
		borderRadius: 'var(--radius-md)',
		border: '1px solid var(--lp-meta-bind-error-border)',
	},
	'.cm-lp-meta-bind-input-wrap': {
		display: 'inline-flex',
		alignItems: 'center',
		gap: '4px',
		verticalAlign: 'middle',
	},
	'.cm-lp-meta-bind-input': {
		appearance: 'none',
		background: 'var(--lp-meta-bind-select-bg)',
		color: 'var(--lp-meta-bind-select-text)',
		border: '1px solid var(--lp-meta-bind-select-border)',
		borderRadius: 'var(--radius-md)',
		padding: '2px 8px',
		fontSize: '0.85em',
		lineHeight: '1.4',
		outline: 'none',
		fontFamily: 'inherit',
	},
	/* WebKit without `field-sizing` (before Safari 26.2) keeps the default width. */
	'.cm-lp-meta-bind-input[type="number"]': {
		fieldSizing: 'content',
		minWidth: '4ch',
		maxWidth: '16ch',
	},
	'.cm-lp-meta-bind-input:focus': {
		borderColor: 'var(--primary)',
		boxShadow: '0 0 0 1px color-mix(in oklab, var(--primary) 30%, transparent)',
	},
	'.cm-lp-meta-bind-input-invalid .cm-lp-meta-bind-input': {
		borderColor: 'var(--lp-meta-bind-error-border, var(--destructive, #ef4444))',
	},
	'.cm-lp-meta-bind-input-error': {
		fontSize: '0.75em',
		color: 'var(--lp-meta-bind-error-text, var(--destructive, #ef4444))',
		fontStyle: 'italic',
	},
	'.cm-lp-meta-bind-toggle': {
		display: 'inline-flex',
		alignItems: 'center',
		verticalAlign: 'middle',
		cursor: 'pointer',
	},
	'.cm-lp-meta-bind-toggle-input': {
		cursor: 'pointer',
		margin: '0',
		width: '14px',
		height: '14px',
		accentColor: 'var(--primary)',
	},
	/* ── Mermaid diagrams ── */
	'.cm-lp-mermaid': {
		display: 'block',
		backgroundColor: 'var(--lp-codeblock-bg)',
		borderRadius: 'var(--radius-md)',
		border: '1px solid var(--lp-codeblock-border)',
		overflow: 'hidden',
		margin: '2px 0',
	},
	'.cm-lp-mermaid-header': {
		display: 'flex',
		alignItems: 'center',
		padding: '4px 12px',
		borderBottom: '1px solid var(--lp-codeblock-border)',
		backgroundColor: 'var(--lp-codeblock-header-bg)',
	},
	'.cm-lp-mermaid-lang': {
		fontSize: '0.7em',
		color: 'var(--lp-codeblock-lang)',
		fontFamily: MONO_FONT_STACK,
		textTransform: 'lowercase',
	},
	'.cm-lp-mermaid-diagram': {
		padding: '16px',
		display: 'flex',
		justifyContent: 'center',
		overflow: 'auto',
	},
	'.cm-lp-mermaid-diagram svg': {
		maxWidth: '100%',
		height: 'auto',
	},
	'.cm-lp-mermaid-error': {
		padding: '10px 12px',
		color: 'var(--lp-collection-error, #f87171)',
		fontSize: '0.75em',
		fontStyle: 'italic',
	},
	/* ── Math (KaTeX) ── */
	'.cm-lp-math-inline': {
		display: 'inline',
		verticalAlign: 'baseline',
	},
	'.cm-lp-math-block': {
		display: 'block',
		padding: '12px 16px',
		margin: '2px 0',
		textAlign: 'center',
		overflow: 'auto',
	},
	'.cm-lp-math-error': {
		color: 'var(--lp-collection-error, #f87171)',
		fontSize: '0.75em',
		fontStyle: 'italic',
		fontFamily: MONO_FONT_STACK,
	},
	/* ── QueryJS ── */
	'.cm-lp-qjs-block': {
		display: 'block',
		padding: '10px 14px',
		margin: '4px 0',
		backgroundColor: 'var(--lp-collection-bg)',
		borderRadius: 'var(--radius-md)',
		border: '1px solid var(--lp-collection-border)',
		fontSize: '0.85em',
		lineHeight: '1.5',
	},
	'.cm-lp-qjs-error': {
		color: 'var(--lp-collection-error, #f87171)',
		fontSize: '0.95em',
		fontStyle: 'italic',
		display: 'flex',
		flexDirection: 'column',
		gap: '8px',
	},
	'.cm-lp-qjs-error-title': {
		fontWeight: '500',
	},
	'.cm-lp-qjs-error-details': {
		fontStyle: 'normal',
		fontSize: '0.8em',
		opacity: '0.85',
	},
	'.cm-lp-qjs-error-details summary': {
		cursor: 'pointer',
		userSelect: 'none',
	},
	'.cm-lp-qjs-error-stack': {
		whiteSpace: 'pre-wrap',
		fontFamily: MONO_FONT_STACK,
		fontSize: '0.9em',
		margin: '4px 0 0 0',
		padding: '6px 8px',
		background: 'var(--lp-codeblock-bg)',
		borderRadius: 'var(--radius-xs)',
		color: 'var(--lp-collection-error, #f87171)',
	},
	'.cm-lp-qjs-run': {
		alignSelf: 'flex-start',
		appearance: 'none',
		background: 'var(--lp-meta-bind-btn-primary-bg, var(--accent))',
		color: 'var(--lp-meta-bind-btn-primary-text, white)',
		border: 'none',
		borderRadius: 'var(--radius-md)',
		padding: '4px 12px',
		fontSize: '0.8em',
		cursor: 'pointer',
		fontStyle: 'normal',
	},
	'.cm-lp-qjs-run:hover': {
		background: 'var(--lp-meta-bind-btn-primary-hover, var(--accent))',
	},
	// Same ring as `.cm-lp-meta-bind-btn:focus-visible`; the UA outline would draw a second one.
	'.cm-lp-qjs-run:focus-visible': {
		outline: 'none',
		boxShadow: '0 0 0 2px var(--ring)',
	},
	// Run again sits inside the 0.95em error wrapper: divide it back out to match the first-run button.
	'.cm-lp-qjs-error .cm-lp-qjs-run': {
		fontSize: 'calc(0.8em / 0.95)',
	},
	'.cm-lp-qjs-loading': {
		color: 'var(--lp-collection-loading)',
		fontSize: '0.95em',
		padding: '4px 0',
	},
	'.cm-lp-qjs-link': {
		color: 'var(--lp-wikilink)',
		textDecoration: 'underline',
		textDecorationColor: 'var(--lp-wikilink-decoration)',
		cursor: 'pointer',
	},
	'.cm-lp-qjs-link:hover': {
		textDecorationColor: 'var(--lp-wikilink)',
	},
	'.cm-lp-qjs-list': {
		margin: '0',
		paddingLeft: '20px',
	},
	// Holds a QueryJS or collection block result table so a wide one scrolls inside the note
	// instead of overflowing it. Resets the editor's `overflow-wrap: anywhere` (CodeMirror line
	// wrapping), which would split words and dates mid-value instead of widening the table.
	'.cm-lp-table-scroll': {
		overflowX: 'auto',
		overflowWrap: 'normal',
		wordBreak: 'normal',
	},
	'.cm-lp-table-scroll th': {
		whiteSpace: 'nowrap',
	},
	'.cm-lp-qjs-table': {
		width: '100%',
		borderCollapse: 'collapse',
		fontSize: '0.95em',
	},
	// Date and number values from QueryJS `renderValue` and collection block cells: never split
	// mid-value across lines.
	'.cm-lp-qjs-nowrap': {
		whiteSpace: 'nowrap',
	},
	'.cm-lp-qjs-table th, .cm-lp-qjs-table td': {
		border: '1px solid var(--lp-collection-border)',
		padding: '7px 12px',
		textAlign: 'left',
	},
	'.cm-lp-qjs-table th': {
		backgroundColor: 'var(--lp-collection-table-header-bg)',
		fontWeight: '600',
	},
	'.cm-lp-qjs-tasklist': {
		listStyle: 'none',
		margin: '0',
		paddingLeft: '4px',
	},
	'.cm-lp-qjs-table-wrapper': {
		display: 'block',
	},
	'.cm-lp-qjs-table-nav': {
		display: 'flex',
		alignItems: 'center',
		justifyContent: 'flex-end',
		gap: '8px',
		marginTop: '6px',
		fontSize: '0.8em',
	},
	'.cm-lp-qjs-table-nav-btn': {
		appearance: 'none',
		background: 'transparent',
		border: '1px solid var(--lp-collection-border)',
		borderRadius: 'var(--radius-md)',
		padding: '2px 10px',
		color: 'inherit',
		cursor: 'pointer',
		fontSize: '0.9em',
	},
	'.cm-lp-qjs-table-nav-btn:hover:not(:disabled)': {
		background: 'var(--lp-collection-table-hover)',
	},
	'.cm-lp-qjs-table-nav-btn:focus-visible': {
		outline: 'none',
		boxShadow: '0 0 0 2px var(--ring)',
	},
	'.cm-lp-qjs-table-nav-btn:disabled': {
		opacity: '0.4',
		cursor: 'not-allowed',
	},
	'.cm-lp-qjs-table-nav-indicator': {
		fontSize: '0.9em',
		opacity: '0.7',
		userSelect: 'none',
	},
});
