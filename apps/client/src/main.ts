import {
  CHARACTER_IDS,
  constants,
  NO_INPUT,
  type CharacterId,
  type InputFrame,
  type SimEvent,
} from '@zodiac/sim';
import { DEFAULT_NET_CONFIG, inputDelayForPing } from '@zodiac/netcode';
import { mount } from 'svelte';
import { writable } from 'svelte/store';

import { loadCourtArt } from './assets/court-art';
import { loadPixelFont } from './assets/pixel-font';
import { MATCH_READY_SPRITES } from './assets/manifest';
import { loadSpriteLibrary, matchReadySheet, type SpriteLibrary } from './assets/sprite-library';
import { createAudio } from './audio/audio';
import { ACTION_BUTTON, boundCodes } from './input/bindings';
import { createKeyboard } from './input/keyboard';
import { connectedGamepads, createLocalInput } from './input/local-input';
import { exposeDebugHandle } from './lib/debug-handle';
import { parseFakeNetFlag } from './net/fake-net-flag';
import {
  createOnlineConnection,
  IDLE_VIEW,
  type MatchBegin,
  type OnlineView,
} from './net/online-connection';
import { netStatsLines } from './net/net-stats-text';
import { createSupabaseAuth } from './net/auth';
import { createGameSession } from './loop/game-session';
import { startGameLoop } from './loop/game-loop';
import { createRenderer } from './render/create-renderer';
import { createDebugOverlay, type DebugOverlay } from './render/debug-overlay';
import { createNetOverlay } from './render/net-overlay';
import type { SpriteChoice } from './render/player-view';
import type { Portrait } from './lib/portrait';
import { renderPortraits } from './render/portraits';
import { createScene } from './render/scene';
import { createTitleView, type TitleView } from './render/title-view';
import { createAccountStore } from './state/account';
import { createAudioSettingsStore } from './state/audio-settings';
import { createBindingsStore } from './state/bindings';
import {
  cancel,
  characterAt,
  confirm,
  createSelect,
  moveCursor,
  pointCursor,
  stepOnGrid,
  tickSelect,
  type Move,
  type SelectState,
  type Slot,
} from './state/character-select';
import { createScreenStore, matchOf, type GameMode, type Screen } from './state/screen';
import type { UiActions } from './ui/actions';
import App from './ui/App.svelte';
import { createGamepadNav } from './ui/gamepad-nav';
import { matchText, onlineMatchText } from './ui/strings';

// Composition root: the only module that knows about every layer (frontend.md).

const gameHost = document.getElementById('game');
const uiHost = document.getElementById('ui');
if (!gameHost || !uiHost) throw new Error('index.html is missing #game or #ui');

const renderer = await createRenderer(gameHost);
const [courtArt, font] = await Promise.all([loadCourtArt(), loadPixelFont()]);
const scene = createScene(renderer.app.stage, courtArt, font);

const audioSettings = createAudioSettingsStore(localStorage);
const audio = createAudio(audioSettings.get());
audioSettings.subscribe(audio.apply);

const bindings = createBindingsStore(localStorage);
const keyboard = createKeyboard();
const input = createLocalInput(keyboard, connectedGamepads, bindings.get);
const gamepadNav = createGamepadNav();

// Accounts (P5.2): a guest session starts without asking. Without Supabase config, or while
// it can't be reached, everything but the account screen works the same.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const account = createAccountStore(
  supabaseUrl && supabaseAnonKey ? createSupabaseAuth(supabaseUrl, supabaseAnonKey) : null,
);
void account.start();

const screen = createScreenStore();
let selectState: SelectState = createSelect('cpu', [0, 1]);
const select = writable<SelectState>(selectState);
const portraits = writable<Partial<Record<CharacterId, Portrait>>>({});

// Online play (P4.9). The server's address is baked in at build time; locally it's the dev
// server on this machine.
const serverUrl: string =
  import.meta.env.VITE_SERVER_URL ?? `${location.protocol}//${location.hostname}:2567`;
const onlineView = writable<OnlineView>(IDLE_VIEW);
/** Our cursor on the online select screen. */
const onlineCursor = writable(0);
let onlineCursorIndex = 0;
let lastRoomPhase: string | null = null;
let prevOnlineInput: InputFrame = 0x3f;

const onSimEvent = (event: SimEvent): void => {
  if (event.type !== 'matchOver') return;
  const info = matchOf(screen.get());
  // Online, the server's result decides when to show it (onMatchEnd).
  if (info?.mode === 'online') return;
  const state = session.state;
  if (!info || !state) return;
  go({ name: 'results', ...info, winner: event.winner, score: [state.score[0], state.score[1]] });
};

// Sprite sheets replace the vector animals for characters whose art is final (P2.10). Dev
// builds can preview every sheet with F3; F2 shows hitboxes.
let sprites: SpriteLibrary = new Map();
const spritesLoaded =
  MATCH_READY_SPRITES.length > 0 || import.meta.env.DEV
    ? loadSpriteLibrary().then((library) => (sprites = library))
    : Promise.resolve(sprites);
let isSpritePreview = false;
const spriteFor: SpriteChoice = (id) =>
  isSpritePreview ? sprites.get(id) : matchReadySheet(sprites, id);
// Select-screen portraits use the match art, so they wait for the sprite sheets.
void spritesLoaded
  .then((library) =>
    renderPortraits(renderer.app.renderer, scene.art, 2, (id) => matchReadySheet(library, id)),
  )
  .then(portraits.set);
let debugOverlay: DebugOverlay | null = null;

// `?fakenet=…` plays vs-CPU matches as two rollback peers over a fake network (P3.6).
const fakeNetwork = parseFakeNetFlag(location.search);
const session = createGameSession(
  scene,
  input,
  [audio.playEvent, onSimEvent],
  spriteFor,
  (report) => {
    // Everything needed to reproduce it: both states and the whole input log (P3.5).
    console.error('Desync: the peers disagree from frame', report.frame, report);
    go({ name: 'title' });
  },
);
// Rollback stats (P3.7): on during fake-network matches, F4 shows them online too.
const netOverlay = createNetOverlay(scene.layers.hud, font);
let isNetOverlayOn = fakeNetwork !== null;

const isOnlineMatch = (s: Screen): boolean =>
  (s.name === 'match' || s.name === 'onlineResults') && s.mode === 'online';
const isOnlinePicking = (view: OnlineView): boolean =>
  view.status !== 'error' && (view.room?.phase === 'select' || view.room?.phase === 'countdown');

function setOnlineCursor(index: number): void {
  onlineCursorIndex = index;
  onlineCursor.set(index);
}

const connection = createOnlineConnection(
  serverUrl,
  {
    onView: (view) => {
      onlineView.set(view);
      const phase = view.room?.phase ?? null;
      if (phase === 'select' && lastRoomPhase !== 'select') {
        // Start on the animal we had (a rematch keeps it), and show the rival where we are.
        const mine = view.room?.players.find((p) => p.seat === view.seat)?.character;
        const index = mine ? CHARACTER_IDS.indexOf(mine) : lastPicks[0];
        setOnlineCursor(index);
        connection.selectCharacter(characterAt(index));
      }
      lastRoomPhase = phase;
      const s = screen.get();
      const isBackBeforeMatch = phase === 'lobby' || phase === 'select' || phase === 'countdown';
      if (
        isOnlineMatch(s) &&
        (isBackBeforeMatch || (s.name === 'match' && view.status === 'error'))
      ) {
        go({ name: 'onlineRoom' });
      } else {
        updateKeyCapture();
      }
    },
    onMatchBegin: ({ start, seat, history }: MatchBegin) => {
      const transport = connection.transport;
      if (!transport) return;
      const config = { seed: start.seed, characters: start.characters, winScore: start.winScore };
      session.start({
        config,
        isVsCpu: false,
        text: onlineMatchText(seat),
        network: null,
        online: {
          localSide: seat,
          transport,
          history,
          // Chosen per match from our recent pings: more delay, fewer and smaller corrections.
          net: {
            ...DEFAULT_NET_CONFIG,
            inputDelayFrames: inputDelayForPing(connection.pingSamplesMs),
          },
          onOver: connection.reportResult,
          onDesync: (report) =>
            console.error('Desync with the rival at frame', report.frame, report),
        },
      });
      go({ name: 'match', mode: 'online', config });
    },
    onOpponentBack: () => session.online?.opponentRestarted(),
    onMatchEnd: () => {
      const s = screen.get();
      if (s.name === 'match' && s.mode === 'online') go({ ...s, name: 'onlineResults' });
    },
  },
  account.accessToken,
);

// The title animals use the match sprites: show them once the sheets are in, so the vector
// placeholders never flash up first.
let titleView: TitleView | null = null;
void spritesLoaded.then(() => {
  if (showsTitleScene(screen.get())) titleView ??= createTitleView(scene, spriteFor);
});
/** Cursor positions from the last select screen, so "pick again" starts where you were. */
let lastPicks: readonly [number, number] = [0, 1];
/** Every button, as if held: after a screen change only fresh presses count. */
const ALL_HELD: InputFrame = 0x3f;
let prevSelectInputs: [InputFrame, InputFrame] = [ALL_HELD, ALL_HELD];
/** Standard-mapping Start: pauses and resumes. */
const START_BUTTON = 9;
let wasStartHeld = true;

// ---------- screens ----------

const showsTitleScene = (s: Screen): boolean => matchOf(s) === null && s.name !== 'select';

function go(next: Screen): void {
  screen.go(next);
  if (matchOf(next) === null) session.stop();
  session.setPaused(next.name === 'paused' || next.name === 'settings');

  if (showsTitleScene(next)) titleView ??= createTitleView(scene, spriteFor);
  else {
    titleView?.destroy();
    titleView = null;
  }

  updateKeyCapture();
  // A button still held from the previous screen must not act on the new one.
  prevSelectInputs = [ALL_HELD, ALL_HELD];
  prevOnlineInput = ALL_HELD;
  gamepadNav.reset();
  wasStartHeld = true;
}

/** During play and character select, game keys must not scroll the page or press buttons. */
function updateKeyCapture(): void {
  const s = screen.get();
  const isGameInput =
    s.name === 'match' ||
    s.name === 'select' ||
    (s.name === 'onlineRoom' && isOnlinePicking(connection.view));
  keyboard.capture(isGameInput ? boundCodes(bindings.get()) : null);
  if (isGameInput && document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function setSelect(next: SelectState): void {
  if (next === selectState) return;
  selectState = next;
  select.set(next);
}

function startMatch(mode: GameMode, characters: readonly [CharacterId, CharacterId]): void {
  const config = {
    // Offline any seed will do; online the server picks it (P4.3).
    seed: Math.floor(Math.random() * 0x1_0000_0000),
    characters,
    winScore: constants.DEFAULT_WIN_SCORE,
  };
  session.start({
    config,
    isVsCpu: mode === 'cpu',
    text: matchText(mode === 'cpu'),
    network: fakeNetwork,
    online: null,
  });
  go({ name: 'match', mode, config });
}

function openSelect(mode: GameMode): void {
  setSelect(createSelect(mode, lastPicks));
  go({ name: 'select', mode });
}

function pause(): void {
  const s = screen.get();
  // An online match can't wait for one player.
  if (s.name === 'match' && s.mode !== 'online') go({ ...s, name: 'paused' });
}

function leaveOnline(): void {
  connection.leave();
  go({ name: 'online' });
}

function enterOnlineRoom(join: () => Promise<void>): void {
  audio.play('select');
  lastRoomPhase = null;
  go({ name: 'onlineRoom' });
  void join();
}

const actions: UiActions = {
  play: () => {
    audio.play('select');
    go({ name: 'modeSelect' });
  },
  openSettings: () => go({ name: 'settings', returnTo: screen.get() }),
  openAccount: () => {
    audio.play('select');
    go({ name: 'account' });
  },
  retryAccount: () => void account.start(),
  signIn: (provider) => void account.signIn(provider),
  signOut: () => void account.signOut(),
  rename: (name) => void account.rename(name),
  back: () => {
    const s = screen.get();
    switch (s.name) {
      case 'modeSelect':
      case 'account':
        go({ name: 'title' });
        break;
      case 'select':
        go({ name: 'modeSelect' });
        break;
      case 'settings':
        go(s.returnTo);
        break;
      case 'online':
        go({ name: 'modeSelect' });
        break;
      case 'onlineJoin':
        go({ name: 'online' });
        break;
      case 'onlineRoom':
      case 'onlineResults':
        leaveOnline();
        break;
      case 'paused':
        go({ ...s, name: 'match' });
        break;
      case 'title':
      case 'match':
      case 'results':
        break;
    }
  },
  chooseMode: (mode) => {
    audio.play('select');
    if (mode === 'online') go({ name: 'online' });
    else openSelect(mode);
  },
  pickCard: (index) => {
    const slot: Slot = selectState.mode === 'versus' && selectState.cursors[0].isLocked ? 1 : 0;
    const next = confirm(pointCursor(selectState, slot, index), slot);
    if (next !== selectState) audio.play('select');
    setSelect(next);
  },
  resume: () => {
    const s = screen.get();
    if (s.name === 'paused') go({ ...s, name: 'match' });
  },
  quitToMenu: () => go({ name: 'title' }),
  rematch: () => {
    const info = matchOf(screen.get());
    if (info) startMatch(info.mode, info.config.characters);
  },
  pickAgain: () => openSelect(matchOf(screen.get())?.mode ?? 'cpu'),
  setVolume: audioSettings.setVolume,
  setMuted: audioSettings.setMuted,
  rebind: bindings.rebind,
  resetControls: bindings.reset,
  quickMatch: () => enterOnlineRoom(connection.quickMatch),
  createRoom: () => enterOnlineRoom(connection.createRoom),
  openJoin: () => go({ name: 'onlineJoin' }),
  joinRoom: (code) => enterOnlineRoom(() => connection.joinRoom(code)),
  pickOnlineCard: (index) => {
    if (!canMoveOnlineCursor()) return;
    setOnlineCursor(index);
    connection.selectCharacter(characterAt(index));
    connection.lock();
    audio.play('select');
  },
  leaveOnline,
  onlineRematch: () => {
    audio.play('select');
    connection.rematch();
  },
};

// Hotkeys from the prototype: P / Esc pause, Q quits from pause, M mutes, Esc goes back.
window.addEventListener('keydown', (e) => {
  // Typing a room code: letters are text, not hotkeys (the field handles Esc itself).
  if (e.repeat || e.target instanceof HTMLInputElement) return;
  const name = screen.get().name;
  if (e.code === 'KeyM') audioSettings.toggleMute();
  else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (name === 'match') pause();
    else if (name === 'paused') actions.resume();
    else if (e.code === 'Escape') actions.back();
  } else if (e.code === 'KeyQ' && name === 'paused') actions.quitToMenu();
  else if (import.meta.env.DEV && e.code === 'F2') {
    e.preventDefault();
    if (debugOverlay) {
      debugOverlay.destroy();
      debugOverlay = null;
    } else debugOverlay = createDebugOverlay(scene.layers.debug);
  } else if (e.code === 'F4' && (fakeNetwork !== null || isOnlineMatch(screen.get()))) {
    e.preventDefault();
    isNetOverlayOn = !isNetOverlayOn;
  } else if (import.meta.env.DEV && e.code === 'F3') {
    e.preventDefault();
    isSpritePreview = !isSpritePreview;
  }
});

mount(App, {
  target: uiHost,
  props: {
    screen,
    select,
    audio: audioSettings,
    bindings,
    portraits,
    online: onlineView,
    onlineCursor,
    account,
    actions,
  },
});

// ---------- per-tick input on screens driven by game controls ----------

/** Directions that move a select cursor around the card grid. */
const GRID_MOVES: readonly Move[] = ['left', 'right', 'up', 'down'];

function tickSelectScreen(): void {
  const mode = selectState.mode;
  const frames: [InputFrame, InputFrame] =
    mode === 'cpu'
      ? [input.read(0, 'solo'), NO_INPUT]
      : [input.read(0, 'versus'), input.read(1, 'versus')];
  let next = selectState;
  for (const slot of [0, 1] as const) {
    const pressed = frames[slot] & ~prevSelectInputs[slot];
    for (const move of GRID_MOVES) {
      if (pressed & ACTION_BUTTON[move]) next = moveCursor(next, slot, move);
    }
    if (pressed & ACTION_BUTTON.hit) next = confirm(next, slot);
    if (pressed & ACTION_BUTTON.skill) next = cancel(next, slot);
  }
  prevSelectInputs = frames;
  if (next !== selectState) audio.play('select');

  const result = tickSelect(next, Math.random);
  if (result.hasRolled) audio.play('select');
  setSelect(result.state);
  if (result.picked) {
    lastPicks = [result.state.cursors[0].index, result.state.cursors[1].index];
    startMatch(mode, result.picked);
  }
}

/** True while we're on the online select screen and not locked in yet. */
function canMoveOnlineCursor(): boolean {
  const view = connection.view;
  const me = view.room?.players.find((p) => p.seat === view.seat);
  return view.room?.phase === 'select' && me !== undefined && !me.isLocked;
}

/** Online character select with game controls: move, and lock in with Hit. */
function tickOnlineSelect(): void {
  const frame = input.read(0, 'solo');
  const pressed = frame & ~prevOnlineInput;
  prevOnlineInput = frame;
  if (!canMoveOnlineCursor()) return;
  const move = GRID_MOVES.find((m) => pressed & ACTION_BUTTON[m]);
  if (move) {
    setOnlineCursor(stepOnGrid(onlineCursorIndex, move));
    connection.selectCharacter(characterAt(onlineCursorIndex));
    audio.play('select');
  }
  if (pressed & ACTION_BUTTON.hit) {
    lastPicks = [onlineCursorIndex, lastPicks[1]];
    connection.lock();
    audio.play('select');
  }
}

function isStartPressed(): boolean {
  const isHeld = connectedGamepads().some((pad) => pad.buttons[START_BUTTON]?.pressed ?? false);
  const isPressed = isHeld && !wasStartHeld;
  wasStartHeld = isHeld;
  return isPressed;
}

const loop = startGameLoop({
  tick: () => {
    scene.advance();
    input.poll();
    const name = screen.get().name;
    if (name === 'select') tickSelectScreen();
    else if (name === 'onlineRoom' && isOnlinePicking(connection.view)) tickOnlineSelect();
    else if (name === 'match') {
      if (isStartPressed()) pause();
      else session.tick();
    } else {
      if (name === 'paused' && isStartPressed()) actions.resume();
      else gamepadNav.poll(connectedGamepads(), uiHost, actions.back);
      // Results: the winner keeps celebrating. Paused / settings: the session is paused.
      session.tick();
    }
  },
  render: () => {
    titleView?.draw();
    session.draw();
    debugOverlay?.draw(session.state);
    const netTest = session.netTest;
    const stats = netTest?.local.stats ?? session.online?.session.stats ?? null;
    netOverlay.draw(
      isNetOverlayOn && stats ? netStatsLines(stats, netTest?.network.conditions ?? null) : null,
    );
    renderer.render();
  },
});

// Offline, a hidden tab pauses the match (frontend.md → Game loop). When it comes back, the
// loop forgets the time it was away instead of catching up.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
  else loop.resetClock();
});

exposeDebugHandle({
  get screen() {
    return screen.get().name;
  },
  get state() {
    return session.state;
  },
  get online() {
    return connection.view;
  },
});
