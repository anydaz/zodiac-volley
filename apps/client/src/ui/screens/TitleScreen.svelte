<script lang="ts">
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = { onplay: () => void; onsettings: () => void };
  let { onplay, onsettings }: Props = $props();
  const t = STRINGS.title;
</script>

<section class="screen">
  <div class="logo"><Headline size={64} tone="gold" level={1}>{t.logo}</Headline></div>
  <p class="tagline">{t.tagline}</p>
  <div class="menu">
    <MenuList label={t.logo}>
      <MenuButton label={t.play} onclick={onplay} isDefault />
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
    animation: sway 3.5s ease-in-out infinite alternate;
  }
  @keyframes sway {
    from {
      rotate: -1.2deg;
    }
    to {
      rotate: 1.2deg;
    }
  }

  .tagline,
  .hint {
    margin: 0;
    font-weight: 700;
    color: var(--color-white);
    -webkit-text-stroke: 0.2em var(--color-ink);
    paint-order: stroke fill;
  }
  .tagline {
    margin-top: var(--space-3);
    font-size: 15px;
  }
  .menu {
    margin-top: 34px;
  }
  .hint {
    margin-top: var(--space-4);
    font-size: 16px;
  }

  @media (prefers-reduced-motion: reduce) {
    .logo {
      animation: none;
    }
  }
</style>
