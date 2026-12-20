<script lang="ts">
  import type { OAuthProvider } from '../../net/auth';
  import type { AccountView } from '../../state/account';
  import Headline from '../components/Headline.svelte';
  import MenuButton from '../components/MenuButton.svelte';
  import MenuList from '../components/MenuList.svelte';
  import { STRINGS } from '../strings';

  type Props = {
    view: AccountView;
    onretry: () => void;
    onsignin: (provider: OAuthProvider) => void;
    onsignout: () => void;
    onrename: (name: string) => void;
    onback: () => void;
  };
  let { view, onretry, onsignin, onsignout, onrename, onback }: Props = $props();
  const t = STRINGS.account;

  const savedName = $derived(view.status === 'ready' ? view.displayName : '');
  // Typing overrides it; only a newly saved name resets the field, not every notice.
  let name = $derived(savedName);
</script>

<section class="screen">
  <Headline scale={4} tone="gold" level={1}>{t.heading}</Headline>

  {#if view.status === 'ready'}
    <p class="name">{view.displayName}</p>
    {#if view.user.isGuest}
      <p class="note">{view.hasLinkConflict ? t.linkConflict : t.guestNote}</p>
      {#if !view.hasLinkConflict}<p class="note">{t.guestKeeps}</p>{/if}
    {:else}
      <form
        class="form"
        onsubmit={(e) => {
          e.preventDefault();
          onrename(name);
        }}
      >
        <label class="note" for="display-name">{t.signedInNote}</label>
        <input
          id="display-name"
          class="field"
          bind:value={name}
          onkeydown={(e) => {
            if (e.key === 'Escape') onback();
          }}
          autocomplete="off"
          spellcheck="false"
          maxlength={16}
          disabled={view.isBusy}
        />
      </form>
    {/if}
    <p class="notice" role="status">{view.notice ? t.notices[view.notice] : ''}</p>
    <div class="menu">
      <MenuList label={t.heading}>
        {#if view.user.isGuest}
          <MenuButton label={t.google} onclick={() => onsignin('google')} isDefault />
          <MenuButton label={t.discord} onclick={() => onsignin('discord')} />
        {:else}
          <MenuButton label={t.save} onclick={() => onrename(name)} />
          <MenuButton label={t.signOut} onclick={onsignout} />
        {/if}
        <MenuButton label={t.back} onclick={onback} isDefault={!view.user.isGuest} />
      </MenuList>
    </div>
  {:else}
    <p class="note">{view.status === 'connecting' ? t.connecting : t.unreachable}</p>
    <div class="menu">
      <MenuList label={t.heading}>
        {#if view.status === 'unreachable'}
          <MenuButton label={t.retry} onclick={onretry} isDefault />
        {/if}
        <MenuButton label={t.back} onclick={onback} isDefault={view.status !== 'unreachable'} />
      </MenuList>
    </div>
  {/if}
</section>

<style>
  .screen {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 50px;
    background: var(--color-scrim-strong);
  }
  .name {
    margin: var(--space-4) 0 0;
    font-size: var(--text-3);
    color: var(--color-gold);
    text-shadow: var(--outline-pixel);
  }
  .note,
  .notice {
    max-width: 600px;
    margin: var(--space-2) 0 0;
    font-size: var(--text-1);
    text-align: center;
    color: var(--color-white);
    text-shadow: var(--outline-pixel);
  }
  .notice {
    min-height: 1em;
    color: var(--color-gold);
  }
  .form {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .field {
    margin-top: var(--space-2);
    width: 300px;
    height: 44px;
    border: 0 solid transparent;
    border-image: var(--frame-menu-item);
    background: none;
    text-align: center;
    font-family: inherit;
    font-size: var(--text-2);
    color: var(--color-gold);
    text-shadow: var(--outline-pixel);
    outline: none;
  }
  .field:focus-visible {
    border-image: var(--frame-menu-item-focus);
  }
  .menu {
    margin-top: var(--space-4);
  }
</style>
