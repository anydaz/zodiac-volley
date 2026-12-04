import { describe, expect, it } from 'vitest';

import { createKeyboard } from './keyboard';

/** Dispatches fake key events (Vitest runs in Node: no `KeyboardEvent`). */
function setup() {
  const target = new EventTarget();
  const keyboard = createKeyboard(target as unknown as Window);
  const send = (type: 'keydown' | 'keyup', code: string): Event => {
    const event = Object.assign(new Event(type, { cancelable: true }), { code });
    target.dispatchEvent(event);
    return event;
  };
  return {
    keyboard,
    down: (code: string) => send('keydown', code),
    up: (code: string) => send('keyup', code),
    blur: () => target.dispatchEvent(new Event('blur')),
  };
}

describe('createKeyboard', () => {
  it('reports keys while they are held', () => {
    const { keyboard, down, up } = setup();
    down('KeyA');
    expect([...keyboard.latch()]).toEqual(['KeyA']);
    expect([...keyboard.latch()]).toEqual(['KeyA']);
    up('KeyA');
    expect([...keyboard.latch()]).toEqual([]);
  });

  it('keeps a tap shorter than a frame for one frame', () => {
    const { keyboard, down, up } = setup();
    down('KeyZ');
    up('KeyZ');
    expect([...keyboard.latch()]).toEqual(['KeyZ']);
    expect([...keyboard.latch()]).toEqual([]);
  });

  it('forgets held keys when the window loses focus', () => {
    const { keyboard, down, blur } = setup();
    down('KeyD');
    blur();
    expect([...keyboard.latch()]).toEqual([]);
  });

  it('blocks browser defaults only for captured keys', () => {
    const { keyboard, down } = setup();
    expect(down('Space').defaultPrevented).toBe(false);
    keyboard.capture(new Set(['Space']));
    expect(down('Space').defaultPrevented).toBe(true);
    expect(down('Tab').defaultPrevented).toBe(false);
    keyboard.capture(null);
    expect(down('Space').defaultPrevented).toBe(false);
  });

  it('stops listening when destroyed', () => {
    const { keyboard, down } = setup();
    keyboard.destroy();
    down('KeyA');
    expect([...keyboard.latch()]).toEqual([]);
  });
});
