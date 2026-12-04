<script lang="ts">
  import { autofocus } from '../focus';

  type Props = {
    label: string;
    onclick: () => void;
    /** The screen's default choice: focused when the screen opens. */
    isDefault?: boolean;
  };
  let { label, onclick, isDefault = false }: Props = $props();

  // One highlight at a time: moving the mouse over an item focuses it, so mouse and keyboard
  // agree. `pointermove`, not `pointerenter`: a menu opening under a still pointer keeps
  // its default choice.
  const focusSelf = (e: PointerEvent): void => {
    if (document.activeElement !== e.currentTarget) (e.currentTarget as HTMLElement).focus();
  };
</script>

{#if isDefault}
  <button class="item" type="button" {onclick} onpointermove={focusSelf} use:autofocus>
    {label}
  </button>
{:else}
  <button class="item" type="button" {onclick} onpointermove={focusSelf}>{label}</button>
{/if}

<style>
  .item {
    position: relative;
    width: 300px;
    height: 42px;
    padding: 0 var(--space-5);
    border: 0 solid transparent;
    background: none;
    cursor: pointer;
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
    white-space: pre;
  }

  .item:focus {
    outline: none;
    border-image: var(--frame-menu-item);
    color: var(--color-gold);
  }

  .item:focus::before {
    content: '▶';
    position: absolute;
    left: var(--space-5);
    top: 50%;
    translate: 0 -50%;
    font-size: var(--text-2);
  }

  .item:focus-visible {
    border-image: var(--frame-menu-item-focus);
  }

  @media (prefers-reduced-motion: reduce) {
    .item {
      transition: none;
    }
  }
</style>
