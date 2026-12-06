/// <reference types="svelte" />
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The game server, e.g. `https://zodiac-volley.fly.dev`. Defaults to port 2567 on this host. */
  readonly VITE_SERVER_URL?: string;
}
