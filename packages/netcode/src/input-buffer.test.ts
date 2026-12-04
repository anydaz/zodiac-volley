import { Button, NO_INPUT } from '@zodiac/sim';
import { describe, expect, it } from 'vitest';

import {
  createInputBuffer,
  createLocalInputBuffer,
  MAX_INPUT_LEAD_FRAMES,
} from './input-buffer.ts';

describe('createInputBuffer', () => {
  it('confirms frames only once every earlier frame is known', () => {
    const buffer = createInputBuffer();
    expect(buffer.confirmedThrough).toBe(-1);
    buffer.add(1, Button.Left);
    expect(buffer.confirmedThrough).toBe(-1);
    expect(buffer.latestFrame).toBe(1);
    buffer.add(0, Button.Right);
    expect(buffer.confirmedThrough).toBe(1);
    expect(buffer.confirmedLog()).toEqual([Button.Right, Button.Left]);
  });

  it('predicts that the last confirmed input stays held', () => {
    const buffer = createInputBuffer();
    expect(buffer.predict(5)).toBe(NO_INPUT);
    buffer.add(0, Button.Hit);
    expect(buffer.predict(5)).toBe(Button.Hit);
    buffer.add(5, Button.Up);
    expect(buffer.predict(5)).toBe(Button.Up);
    expect(buffer.predict(4)).toBe(Button.Hit);
  });

  it('accepts a duplicate but keeps the first value on a conflict', () => {
    const buffer = createInputBuffer();
    expect(buffer.add(0, Button.Hit)).toBe('added');
    expect(buffer.add(0, Button.Hit)).toBe('known');
    expect(buffer.add(0, Button.Up)).toBe('conflict');
    expect(buffer.get(0)).toBe(Button.Hit);
  });

  it('rejects frames that are negative, fractional or too far ahead', () => {
    const buffer = createInputBuffer();
    expect(buffer.add(-1, NO_INPUT)).toBe('outOfRange');
    expect(buffer.add(1.5, NO_INPUT)).toBe('outOfRange');
    expect(buffer.add(MAX_INPUT_LEAD_FRAMES, NO_INPUT)).toBe('outOfRange');
    expect(buffer.add(MAX_INPUT_LEAD_FRAMES - 1, NO_INPUT)).toBe('added');
  });
});

describe('createLocalInputBuffer', () => {
  it('plays the first delayed frames with nothing held', () => {
    const buffer = createLocalInputBuffer(2);
    expect(buffer.confirmedLog()).toEqual([NO_INPUT, NO_INPUT]);
  });

  it('applies an input delayFrames after the frame it was pressed on', () => {
    const buffer = createLocalInputBuffer(2);
    expect(buffer.schedule(0, Button.Hit)).toBe(2);
    expect(buffer.get(2)).toBe(Button.Hit);
    expect(buffer.confirmedThrough).toBe(2);
  });

  it('applies input on the same frame with no delay', () => {
    const buffer = createLocalInputBuffer(0);
    buffer.schedule(0, Button.Up);
    expect(buffer.get(0)).toBe(Button.Up);
  });

  it('refuses to schedule a frame twice', () => {
    const buffer = createLocalInputBuffer(2);
    buffer.schedule(0, Button.Hit);
    expect(() => buffer.schedule(0, Button.Up)).toThrow(/already scheduled/);
  });

  it('refuses a negative delay', () => {
    expect(() => createLocalInputBuffer(-1)).toThrow(RangeError);
  });
});
