<script lang="ts">
  import type { Snippet } from 'svelte';

  import { moveFocus } from '../focus';

  type Props = { label: string; children: Snippet };
  let { label, children }: Props = $props();

  // Arrow keys and W/S move between the items, like the prototype's menu cursor.
  const onkeydown = (e: KeyboardEvent): void => {
    const dir =
      e.code === 'ArrowUp' || e.code === 'KeyW'
        ? -1
        : e.code === 'ArrowDown' || e.code === 'KeyS'
          ? 1
          : 0;
    if (dir === 0) return;
    e.preventDefault();
    moveFocus(e.currentTarget as HTMLElement, dir);
  };
</script>

<div
  class="menu"
  role="toolbar"
  tabindex="-1"
  aria-orientation="vertical"
  aria-label={label}
  {onkeydown}
>
  {@render children()}
</div>

<style>
  .menu {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
  }
</style>
