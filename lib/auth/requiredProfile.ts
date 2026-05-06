export type RequiredProfileShape = {
    first_name?: string | null;
    last_name?: string | null;
    nickname?: string | null;
    phone?: string | null;
};

function hasText(v: unknown) {
    return typeof v === 'string' && v.trim().length > 0;
}

export function hasTwoLastNames(lastName: unknown) {
    if (!hasText(lastName)) return false;
    return String(lastName)
        .trim()
        .split(/\s+/)
        .filter(Boolean).length >= 2;
}

export function isProfileMissingRequiredData(
    profile: RequiredProfileShape | null | undefined,
    email: string | null | undefined
) {
    if (!profile) return true;
    return !(
        hasText(profile.first_name) &&
        hasTwoLastNames(profile.last_name) &&
        hasText(profile.nickname) &&
        hasText(profile.phone) &&
        hasText(email)
    );
}
