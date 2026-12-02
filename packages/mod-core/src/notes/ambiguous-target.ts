/**
 * A picked or typed link target the pickers refuse. They throw it so a caller can skip the one note and go on,
 * while other picker failures still end the run.
 */
export class RefusedTargetError extends Error {
	override name = 'RefusedTargetError';
}

/** A picked or typed link target the host could resolve to more than one note */
export class AmbiguousTargetError extends RefusedTargetError {
	override name = 'AmbiguousTargetError';
}
