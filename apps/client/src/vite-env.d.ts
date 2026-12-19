/// <reference types="svelte" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The game server, e.g. `https://game.andydarmawan.com` (a path prefix works too). Defaults to port 2567 on this host. */
  readonly VITE_SERVER_URL?: string;
  /** Supabase project URL. With the anon key, enables accounts; without, the game runs as a guest offline. */
  readonly VITE_SUPABASE_URL?: string;
  /** Supabase anon (public) key. RLS guards the data; never put the service-role key here. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
}
