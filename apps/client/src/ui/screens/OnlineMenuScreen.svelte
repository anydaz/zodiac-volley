<script lang="ts">
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = {
    onquickmatch: () => void;
    oncreate: () => void;
    onjoin: () => void;
    onback: () => void;
  };
  let { onquickmatch, oncreate, onjoin, onback }: Props = $props();
  const t = STRINGS.online;
</script>

<section class="screen">
  <Headline scale={4} tone="gold" level={1}>{t.heading}</Headline>
  <div class="menu">
    <MenuList label={t.heading}>
      <MenuButton label={t.quickMatch} onclick={onquickmatch} isDefault />
      <MenuButton label={t.createRoom} onclick={oncreate} />
      <MenuButton label={t.joinRoom} onclick={onjoin} />
      <MenuButton label={t.back} onclick={onback} />
    </MenuList>
  </div>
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
</style>
