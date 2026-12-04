<script lang="ts">
  import { STRINGS } from '../strings';
</script>

<p class="badge" role="status"><span aria-hidden="true">🔇</span> {STRINGS.muted}</p>

<style>
  .badge {
    position: absolute;
    left: 50%;
    bottom: 10px;
    translate: -50% 0;
    margin: 0;
    padding: 2px var(--space-3);
    border-radius: var(--radius-pill);
    background: var(--color-panel);
    font-size: 13px;
    font-weight: 700;
    color: var(--color-white);
  }
</style>
