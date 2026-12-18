import type { MockDbState } from '#lib/data/mock-db.ts';
import type { ProfileBadge, User } from '#lib/domain/types.ts';

/**
 * A person's badges, in registry order. Their own profile also lists the ones still to earn: the
 * required badges, and the badges of the classrooms they belong to. Everyone else sees only what
 * they earned. Badges belong to the person, so ones earned in another classroom stay.
 */
export function badgesOf(state: MockDbState, user: User, earnedOnly: boolean): ProfileBadge[] {
	const earned = new Map(
		state.earnedBadges.filter((e) => e.userId === user.id).map((e) => [e.badgeId, e.earnedAt])
	);
	const myClassrooms = new Set(
		state.memberships.filter((m) => m.userId === user.id).map((m) => m.classroomId)
	);
	return state.badges
		.filter((badge) => {
			if (earned.has(badge.id)) return true;
			if (earnedOnly) return false;
			return badge.kind !== 'classroom' || myClassrooms.has(badge.classroomId ?? '');
		})
		.map((badge) => ({
			...structuredClone(badge),
			earnedAt: earned.get(badge.id) ?? null,
			classroomName: state.classrooms.find((c) => c.id === badge.classroomId)?.name ?? null
		}));
}
