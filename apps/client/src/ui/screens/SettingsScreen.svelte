<script lang="ts">
  import { ACTIONS, type Action, type Bindings, type PlayerSlot } from '../../input/bindings';
  import type { AudioSettings } from '../../state/audio-settings';
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import { autofocus } from '../focus';
  import { keyLabel, STRINGS } from '../strings';

  type Props = {
    audio: AudioSettings;
    bindings: Bindings;
    onvolume: (volume: number) => void;
    onmute: (isMuted: boolean) => void;
    onrebind: (slot: PlayerSlot, action: Action, code: string) => void;
    onresetcontrols: () => void;
    onback: () => void;
  };
  let { audio, bindings, onvolume, onmute, onrebind, onresetcontrols, onback }: Props = $props();
  const t = STRINGS.settings;
  const SLOTS: readonly PlayerSlot[] = [0, 1];

  let waiting: { slot: PlayerSlot; action: Action } | null = $state(null);

  // While waiting for a key, take it before anything else sees it (game input, hotkeys).
  const onkeydowncapture = (e: KeyboardEvent): void => {
    if (!waiting) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code !== 'Escape') onrebind(waiting.slot, waiting.action, e.code);
    waiting = null;
  };

  const keysOf = (slot: PlayerSlot, action: Action): string => {
    const codes = bindings.players[slot].keys[action];
    return codes.length > 0 ? codes.map(keyLabel).join(' · ') : t.unbound;
  };
</script>

<svelte:window {onkeydowncapture} />

<section class="screen">
  <div class="heading"><Headline scale={3} tone="gold" level={1}>{t.heading}</Headline></div>

  <div class="panel">
    <div class="sound">
      <h2>{t.sound}</h2>
      <label class="field">
        <span>{t.volume}</span>
        <input
          type="range"
          min="0"
          max="100"
          step="5"
          value={Math.round(audio.volume * 100)}
          style:--fill="{Math.round(audio.volume * 100)}%"
          oninput={(e) => onvolume(Number(e.currentTarget.value) / 100)}
          use:autofocus
        />
      </label>
      <label class="field check">
        <input
          type="checkbox"
          checked={audio.isMuted}
          onchange={(e) => onmute(e.currentTarget.checked)}
        />
        <span>{t.mute}</span>
      </label>
      <p class="note">{t.gamepad}</p>
    </div>

    <div class="controls">
      <h2>{t.controls}</h2>
      <table>
        <thead>
          <tr>
            <th scope="col">{t.action}</th>
            {#each SLOTS as slot (slot)}<th scope="col">{t.player(slot)}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each ACTIONS as action (action)}
            <tr>
              <th scope="row">{t.actions[action]}</th>
              {#each SLOTS as slot (slot)}
                {@const isWaiting = waiting?.slot === slot && waiting.action === action}
                <td>
                  <button
                    class="key"
                    class:waiting={isWaiting}
                    type="button"
                    aria-label={t.rebindLabel(t.actions[action], slot)}
                    onclick={() => (waiting = isWaiting ? null : { slot, action })}
                  >
                    {isWaiting ? t.pressKey : keysOf(slot, action)}
                  </button>
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
      </table>
      <button class="reset" type="button" onclick={onresetcontrols}>{t.resetControls}</button>
    </div>
  </div>

  <div class="back"><MenuButton label={t.back} onclick={onback} /></div>
</section>

<style>
  .screen {
    position: absolute;
    inset: 0;
    background: var(--color-scrim-heavy);
    color: var(--color-white);
  }
  .heading {
    position: absolute;
    top: 18px;
    left: 0;
    right: 0;
  }
  .panel {
    position: absolute;
    top: 70px;
    left: 40px;
    right: 40px;
    display: grid;
    grid-template-columns: 230px 1fr;
    gap: var(--space-5);
    padding: var(--space-4) var(--space-5);
    border: 0 solid transparent;
    border-image: var(--frame-panel);
  }
  h2 {
    margin: 0 0 var(--space-3);
    font-size: var(--text-2);
    color: var(--color-gold);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin-bottom: var(--space-3);
    font-size: var(--text-1);
  }
  .field.check {
    flex-direction: row;
    align-items: center;
    gap: var(--space-2);
  }
  /* Pixel slider: a framed track filled gold up to the value, and a pixel thumb. */
  input[type='range'] {
    width: 100%;
    height: 20px;
    margin: 0;
    background: none;
    appearance: none;
  }
  input[type='range']::-webkit-slider-runnable-track {
    height: 12px;
    border: 0 solid transparent;
    border-image: var(--frame-slider-track);
    background: linear-gradient(
      to right,
      var(--color-gold) var(--fill),
      var(--color-slider-empty) var(--fill)
    );
  }
  input[type='range']::-moz-range-track {
    height: 12px;
    border: 0 solid transparent;
    border-image: var(--frame-slider-track);
    background: linear-gradient(
      to right,
      var(--color-gold) var(--fill),
      var(--color-slider-empty) var(--fill)
    );
  }
  input[type='range']::-webkit-slider-thumb {
    width: 12px;
    height: 20px;
    margin-top: -4px;
    border: none;
    border-radius: 0;
    background: var(--image-slider-thumb) 0 0 / 100% 100%;
    appearance: none;
  }
  input[type='range']::-moz-range-thumb {
    width: 12px;
    height: 20px;
    border: none;
    border-radius: 0;
    background: var(--image-slider-thumb) 0 0 / 100% 100%;
  }
  /* Pixel checkbox: two whole images, off and on. */
  input[type='checkbox'] {
    width: 20px;
    height: 20px;
    margin: 0;
    background: var(--image-checkbox) 0 0 / 100% 100%;
    appearance: none;
    cursor: pointer;
  }
  input[type='checkbox']:checked {
    background-image: var(--image-checkbox-on);
  }
  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }
  .note {
    margin: var(--space-4) 0 0;
    font-size: var(--text-1);
    line-height: 1.4;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-1);
  }
  th {
    text-align: left;
    padding: 3px var(--space-2) 3px 0;
  }
  thead th {
    font-size: var(--text-1);
    color: var(--color-gold);
  }
  td {
    padding: 3px var(--space-1);
  }
  .key,
  .reset {
    width: 100%;
    min-height: 28px;
    padding: 2px var(--space-2);
    border: 0 solid transparent;
    border-image: var(--frame-key);
    background: none;
    font-size: var(--text-1);
    cursor: pointer;
  }
  .key:hover,
  .reset:hover {
    border-image: var(--frame-key-hover);
  }
  .key.waiting {
    border-image: var(--frame-key-waiting);
    color: var(--color-gold);
  }
  .reset {
    width: auto;
    margin-top: var(--space-3);
    padding: 2px var(--space-4);
  }
  .back {
    position: absolute;
    bottom: 22px;
    left: 0;
    right: 0;
    display: flex;
    justify-content: center;
  }
</style>
