<script lang="ts">
  import { cleanRoomCode, ROOM_CODE_LENGTH } from '../../net/room-code';
  import { autofocus } from '../focus';
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = { onjoin: (code: string) => void; onback: () => void };
  let { onjoin, onback }: Props = $props();
  const t = STRINGS.online;

  let code = $state('');
  const isComplete = $derived(code.length === ROOM_CODE_LENGTH);
  const submit = (): void => {
    if (isComplete) onjoin(code);
  };
</script>

<section class="screen">
  <Headline scale={4} tone="gold" level={1}>{t.joinHeading}</Headline>
  <form
    class="form"
    onsubmit={(e) => {
      e.preventDefault();
      submit();
    }}
  >
    <label class="label" for="room-code">{t.codeLabel}</label>
    <input
      id="room-code"
      class="code"
      value={code}
      oninput={(e) => (code = cleanRoomCode(e.currentTarget.value))}
      onkeydown={(e) => {
        // Esc leaves the field and the screen, like everywhere else.
        if (e.key === 'Escape') onback();
      }}
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
      maxlength={ROOM_CODE_LENGTH}
      aria-describedby="room-code-hint"
      use:autofocus
    />
    <p id="room-code-hint" class="hint">{t.codeHint}</p>
  </form>
  <div class="menu">
    <MenuList label={t.joinHeading}>
      <MenuButton
        label={isComplete ? t.join : `${t.join} (${code.length}/${ROOM_CODE_LENGTH})`}
        onclick={submit}
      />
      <MenuButton label={t.back} onclick={onback} />
    </MenuList>
  </div>
</section>

<style>
  .screen {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 70px;
  }
  .form {
    margin-top: var(--space-6);
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .label,
  .hint {
    margin: 0;
    font-size: var(--text-2);
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
  .hint {
    margin-top: var(--space-2);
  }
  .code {
    margin-top: var(--space-2);
    width: 300px;
    height: 54px;
    border: 0 solid transparent;
    border-image: var(--frame-menu-item);
    background: none;
    text-align: center;
    font-family: inherit;
    font-size: var(--text-3);
    letter-spacing: 6px;
    color: var(--color-gold);
    text-shadow: var(--outline-pixel);
    outline: none;
  }
  .code:focus-visible {
    border-image: var(--frame-menu-item-focus);
  }
  .menu {
    margin-top: var(--space-5);
  }
</style>
