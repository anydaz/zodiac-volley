<script lang="ts">
  type Props = { message: string };
  let { message }: Props = $props();
</script>

<p class="banner" role="status">{message}</p>

<style>
  .banner {
    position: absolute;
    top: 64px;
    left: 50%;
    transform: translateX(-50%);
    margin: 0;
    padding: var(--space-2) var(--space-4);
    border: 0 solid transparent;
    border-image: var(--frame-panel);
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
    white-space: nowrap;
  }
</style>
