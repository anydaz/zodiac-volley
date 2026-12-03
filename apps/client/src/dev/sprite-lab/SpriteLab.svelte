<script lang="ts">
  import { onMount } from 'svelte';

  import { ANIMATION_NAMES, type AnimationName } from '../../assets/animations';
  import type { CharacterId } from '../../assets/manifest';
  import type { Facing } from '../../render/create-character-view';
  import {
    createSpriteLab,
    type FrameInfo,
    type LabBackground,
    type SpriteLab,
  } from './create-sprite-lab';

  type Props = {
    character: CharacterId;
    animation: AnimationName | 'all';
    zoom: number;
    facing: Facing;
    background: LabBackground;
    showHitbox: boolean;
    playing: boolean;
    speed: number;
    frame: number;
    loopAll: boolean;
  };

  let props: Props = $props();
  let host: HTMLDivElement | undefined = $state();
  let lab: SpriteLab | undefined = $state();
  let info: FrameInfo | undefined = $state();
  let error = $state('');

  const options = $derived({
    character: props.character,
    animations: props.animation === 'all' ? ANIMATION_NAMES : [props.animation],
    zoom: props.zoom,
    facing: props.facing,
    background: props.background,
    showHitbox: props.showHitbox,
    playing: props.playing,
    speed: props.speed,
    frame: props.frame,
    loopAll: props.loopAll,
  });

  onMount(() => {
    let isCancelled = false;
    let created: SpriteLab | undefined;
    if (host) {
      createSpriteLab(host, (i) => (info = i)).then(
        (l) => {
          created = l;
          if (isCancelled) l.destroy();
          else lab = l;
        },
        (e: unknown) => (error = e instanceof Error ? e.message : String(e)),
      );
    }
    return () => {
      isCancelled = true;
      created?.destroy();
    };
  });

  $effect(() => {
    lab?.update(options).catch((e: unknown) => {
      error = e instanceof Error ? e.message : String(e);
    });
  });
</script>

<div class="lab">
  <div bind:this={host}></div>
  {#if error}
    <p class="error">{error}</p>
  {:else if info && props.animation !== 'all'}
    <p class="info">
      {info.animation} · frame {info.frame + 1} / {info.frameCount} · {info.durationMs} ms
    </p>
  {/if}
</div>

<style>
  .lab {
    display: inline-flex;
    flex-direction: column;
    gap: 8px;
    font:
      13px system-ui,
      sans-serif;
  }
  .lab :global(canvas) {
    image-rendering: pixelated;
  }
  .info {
    margin: 0;
    color: #6b7280;
    font-variant-numeric: tabular-nums;
  }
  .error {
    margin: 0;
    color: #c0392b;
  }
</style>
