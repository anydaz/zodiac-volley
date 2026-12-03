<script lang="ts">
  type Props = { version: string };
  let { version }: Props = $props();
</script>

<p class="badge">v{version}</p>

<style>
  .badge {
    position: absolute;
    right: 12px;
    bottom: 8px;
    margin: 0;
    font:
      12px system-ui,
      sans-serif;
    color: #ffffffaa;
  }
</style>
