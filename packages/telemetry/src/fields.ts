// The registry of every field on a wide event. event.set() accepts only these keys.
// Add a key here in the same change that first sets it; search for an existing key first.
export interface EventFields {
	// Request (http.* and http.route come from the instrumentation)
	"app.request.id": string;
	"app.api.operation_id": string;
	"app.slo.class": "standard" | "slow" | "background";
	// Identity
	"user.id": string;
	"app.auth.method": "session" | "mcp";
	// Client link (untrusted headers; never used for auth)
	"app.posthog.session_id": string;
	"app.posthog.distinct_id": string;
	"app.client.version": string;
	"app.client.platform": string;
	// Outcome
	"error.type": string;
	"app.error.code": string;
	"app.timeout": boolean;
	// Rollups (written by RollupSpanProcessor)
	"app.db.query_count": number;
	"app.db.duration_ms": number;
	"app.http_client.call_count": number;
	"app.http_client.duration_ms": number;
	// Cron runs
	"app.cron.name": string;
	"app.cron.scheduled_at": string;
	// Settings
	"app.settings.created": boolean;
	// Block types
	"app.block_type.id": string;
	"app.block_type.kind": "body" | "mind" | "care";
	"app.block_type.count": number;
	// Blocks
	"app.block.id": string;
	"app.block.source": "manual" | "solver";
	"app.block.duration_min": number;
	"app.block.count": number;
	"app.blocks.range_days": number;
	// One-off events (title is never recorded)
	"app.event.id": string;
	// Fasts
	"app.fast.id": string;
	"app.fast.source": "manual" | "solver";
	"app.fast.goal_min": number;
	"app.solver.fast_placed_count": number;
	/** Planned fasts started later than their start-by time because a kept eating block was in the way. */
	"app.solver.fast_shifted_count": number;
	// Calendar in (Proton busy feed)
	"app.ics_in.event_count": number;
	"app.ics_in.recurring_expanded_count": number;
	"app.ics_in.fetch_status": "ok" | "error";
	"app.ics_in.feed_count": number;
	"app.ics_in.feed_id": string;
	"app.busy_event.count": number;
	// Calendar out (feed for Proton). Never record the token.
	"app.ics_out.block_count": number;
	// Push reminders
	"app.push.due_count": number;
	/** Of due_count, how many were one-off events (the rest are blocks). */
	"app.push.event_due_count": number;
	/** Fasts that reached their goal this run (one push each). */
	"app.push.fast_goal_count": number;
	"app.push.sent_count": number;
	"app.push.failed_count": number;
	"app.push.expired_removed_count": number;
	// MCP
	"app.mcp.client_id": string;
	"app.mcp.scopes": string;
	"app.mcp.tool": string;
	// Rules
	"app.rule.id": string;
	"app.rule.type":
		| "follows"
		| "precedes"
		| "gap"
		| "window"
		| "overlap-allow"
		| "quota"
		| "container"
		| "repeat-inside"
		| "fast";
	"app.rules.violation_count": number;
	"app.blocks.companion_count": number;
	// Solver ("Plan week")
	"app.solver.duration_ms": number;
	"app.solver.placed_count": number;
	"app.solver.removed_count": number;
	"app.solver.unfit_count": number;
	"app.solver.stacked_count": number;
	"app.solver.horizon_days": number;
	"app.solver.goal_count": number;
	"app.solver.container_count": number;
	"app.solver.repeat_placed_count": number;
	"app.plan.hash_matched": boolean;
	"app.plan.mode": "rest" | "clashes";
	"app.solver.clash_count": number;
	// kcal rewards (meal names, menu links and email addresses are never recorded)
	"app.kcal.amount": number;
	"app.kcal.balance": number;
	"app.reward.id": string;
	"app.redemption.id": string;
	"app.reward.lookup_found": boolean;
	"app.email.status": "sent" | "failed" | "off";
	"app.email.cc_count": number;
}
