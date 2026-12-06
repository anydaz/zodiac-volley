<script lang="ts">
  import type { GameMode } from '../../state/screen';
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = { onchoose: (mode: GameMode) => void; onback: () => void };
  let { onchoose, onback }: Props = $props();
  const t = STRINGS.modeSelect;
</script>

<section class="screen">
  <Headline scale={4} tone="gold" level={1}>{t.heading}</Headline>
  <div class="menu">
    <MenuList label={t.heading}>
      <MenuButton label={t.vsCpu} onclick={() => onchoose('cpu')} isDefault />
      <MenuButton label={t.versus} onclick={() => onchoose('versus')} />
      <MenuButton label={t.online} onclick={() => onchoose('online')} />
      <MenuButton label={t.back} onclick={onback} />
    </MenuList>
  </div>
  <p class="hint">{STRINGS.title.hint}</p>
</section>

<style>
  .screen {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 70px;
  }
  .menu {
    margin-top: 40px;
  }
  .hint {
    margin: var(--space-4) 0 0;
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
</style>
