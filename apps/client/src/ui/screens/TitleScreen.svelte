<script lang="ts">
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = {
    onplay: () => void;
    onsettings: () => void;
    /** Null when accounts aren't configured (offline-only build). */
    onaccount: (() => void) | null;
  };
  let { onplay, onsettings, onaccount }: Props = $props();
  const t = STRINGS.title;
</script>

<section class="screen">
  <div class="logo"><Headline scale={6} tone="gold" level={1}>{t.logo}</Headline></div>
  <p class="tagline">{t.tagline}</p>
  <div class="menu">
    <MenuList label={t.logo}>
      <MenuButton label={t.play} onclick={onplay} isDefault />
      {#if onaccount}<MenuButton label={t.account} onclick={onaccount} />{/if}
      <MenuButton label={t.settings} onclick={onsettings} />
    </MenuList>
  </div>
  <p class="hint">{t.hint}</p>
</section>

<style>
  .screen {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 56px;
  }

  .logo {
    animation: bob 1.6s steps(2, jump-none) infinite alternate;
  }
  /* Whole font px only (the logo is at 6 stage px per font px). */
  @keyframes bob {
    to {
      translate: 0 -6px;
    }
  }

  .tagline,
  .hint {
    margin: 0;
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
  .tagline {
    margin-top: var(--space-3);
    font-size: var(--text-2);
  }
  .menu {
    margin-top: 34px;
  }
  .hint {
    margin-top: var(--space-4);
    font-size: var(--text-2);
  }

  @media (prefers-reduced-motion: reduce) {
    .logo {
      animation: none;
    }
  }
</style>
