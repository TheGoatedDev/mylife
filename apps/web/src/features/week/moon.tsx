// Waxing moon whose lit part is the fraction of awake time planned (DESIGN.md: day head moon).
export function Moon({ fraction, size = 30, label }: { fraction: number; size?: number; label?: string }) {
	const f = Math.min(Math.max(fraction, 0), 1);
	const r = size / 2;
	const rx = Math.abs(1 - 2 * f) * r;
	return (
		<svg
			width={size}
			height={size}
			viewBox={`0 0 ${size} ${size}`}
			role={label ? "img" : undefined}
			aria-label={label}
			aria-hidden={label ? undefined : true}
			className="shrink-0"
		>
			<circle cx={r} cy={r} r={r} fill="var(--night-600)" />
			{f > 0 && (
				<path
					d={`M${r} 0A${r} ${r} 0 0 1 ${r} ${size}A${rx} ${r} 0 0 ${f > 0.5 ? 1 : 0} ${r} 0Z`}
					fill="var(--cream-200)"
				/>
			)}
		</svg>
	);
}
