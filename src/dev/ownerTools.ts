/**
 * Owner tools (the creator fighter's control panel and instant unlock).
 *
 * Present in `npm run dev` and in builds made with VITE_OWNER_TOOLS=true. Only the owner's PRIVATE
 * artifact build sets that flag (see `npm run build:artifact`); public builds compile the panel out.
 * This is a build-time switch, not a hidden URL: a public build does not contain the code at all.
 */
export const OWNER_TOOLS: boolean = import.meta.env.DEV || import.meta.env.VITE_OWNER_TOOLS === 'true';
