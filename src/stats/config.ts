// Play stats settings. Nothing is collected, and the age question never shows, until at
// least one of the two routes below is switched on.

/** PostHog project key ("phc_..."). Public by design. Empty = the 13-and-up route is off. */
export const POSTHOG_KEY: string = import.meta.env.VITE_POSTHOG_KEY ?? '';
export const POSTHOG_HOST: string = import.meta.env.VITE_POSTHOG_HOST ?? 'https://us.i.posthog.com';

/**
 * The under-13 route (a smaller set of events, to our own Supabase only).
 * KEEP OFF until a children's-privacy lawyer confirms whether it needs a parent's permission,
 * and supabase/stats.sql has been run.
 */
export const KIDS_ROUTE_ON: boolean = import.meta.env.VITE_KIDS_STATS === 'on';

/** Where the game is running. The store apps will set their own value. */
export const PLATFORM = 'web';
/** The live site. Other *.vercel.app addresses are previews, so their events count as testers. */
export const LIVE_HOST = 'horse-champions-derby.vercel.app';
