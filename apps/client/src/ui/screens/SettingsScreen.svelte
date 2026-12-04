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
  <div class="heading"><Headline size={34} tone="gold" level={1}>{t.heading}</Headline></div>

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
    border-radius: var(--radius-card);
    background: var(--color-panel-strong);
  }
  h2 {
    margin: 0 0 var(--space-3);
    font-size: 16px;
    font-weight: 800;
    color: var(--color-gold);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    margin-bottom: var(--space-3);
    font-size: 14px;
    font-weight: 700;
  }
  .field.check {
    flex-direction: row;
    align-items: center;
    gap: var(--space-2);
  }
  input[type='range'] {
    width: 100%;
    accent-color: var(--color-gold);
  }
  input[type='checkbox'] {
    width: 18px;
    height: 18px;
    accent-color: var(--color-gold);
  }
  input:focus-visible,
  button:focus-visible {
    outline: 3px solid var(--color-focus);
    outline-offset: 2px;
  }
  .note {
    margin: var(--space-4) 0 0;
    font-size: 12px;
    line-height: 1.5;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 13px;
  }
  th {
    text-align: left;
    font-weight: 700;
    padding: 3px var(--space-2) 3px 0;
  }
  thead th {
    font-size: 12px;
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
    border: 1px solid rgb(255 255 255 / 0.35);
    border-radius: var(--radius-control);
    background: rgb(255 255 255 / 0.1);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
  }
  .key:hover,
  .reset:hover {
    background: rgb(255 255 255 / 0.2);
  }
  .key.waiting {
    border-color: var(--color-gold);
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
