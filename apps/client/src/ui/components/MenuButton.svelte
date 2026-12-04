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
    border: none;
    border-radius: var(--radius-pill);
    background: transparent;
    cursor: pointer;
    font-size: 24px;
    font-weight: 800;
    color: var(--color-white);
    -webkit-text-stroke: var(--outline-text) var(--color-ink);
    paint-order: stroke fill;
    white-space: pre;
    transition:
      font-size 80ms ease-out,
      background-color 80ms ease-out;
  }

  .item:focus {
    outline: none;
    background: var(--color-panel);
    color: var(--color-gold);
    font-size: 28px;
  }

  .item:focus::before {
    content: '▶';
    position: absolute;
    left: var(--space-5);
    top: 50%;
    translate: 0 -50%;
    font-size: 20px;
  }

  .item:focus-visible {
    box-shadow: 0 0 0 3px var(--color-focus);
  }

  @media (prefers-reduced-motion: reduce) {
    .item {
      transition: none;
    }
  }
</style>
