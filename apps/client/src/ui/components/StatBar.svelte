<script lang="ts">
  type Props = { label: string; value: number; color: string; description: string };
  let { label, value, color, description }: Props = $props();
  const PIPS = [1, 2, 3, 4, 5];
</script>

<div class="stat" role="img" aria-label={description}>
  <span class="label" aria-hidden="true">{label}</span>
  <span class="pips" aria-hidden="true">
    {#each PIPS as pip (pip)}
      <span class="pip" style:background={pip <= value ? color : null}></span>
    {/each}
  </span>
</div>

<style>
  .stat {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .label {
    width: 32px;
    font-size: var(--text-1);
    color: var(--color-card-muted);
  }

  .pips {
    display: flex;
    gap: var(--space-1);
  }

  .pip {
    width: 18px;
    height: 12px;
    border-radius: 0;
    box-shadow: inset 0 -2px rgb(0 0 0 / 0.15);
    background: var(--color-bar-empty);
  }
</style>
