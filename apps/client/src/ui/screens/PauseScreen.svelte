<script lang="ts">
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = { onresume: () => void; onsettings: () => void; onquit: () => void };
  let { onresume, onsettings, onquit }: Props = $props();
  const t = STRINGS.pause;
</script>

<section class="screen" aria-label={t.heading}>
  <Headline size={52} level={1}>{t.heading}</Headline>
  <div class="menu">
    <MenuList label={t.heading}>
      <MenuButton label={t.resume} onclick={onresume} isDefault />
      <MenuButton label={t.settings} onclick={onsettings} />
      <MenuButton label={t.quit} onclick={onquit} />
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
    /* Below the HUD's serve / point message (y 170), like the prototype. */
    padding-top: 196px;
    background: var(--color-scrim-strong);
  }
  .menu {
    margin-top: var(--space-5);
  }
  .hint {
    margin: var(--space-4) 0 0;
    font-size: 18px;
    font-weight: 800;
    color: var(--color-white);
    -webkit-text-stroke: 0.2em var(--color-ink);
    paint-order: stroke fill;
  }
</style>
