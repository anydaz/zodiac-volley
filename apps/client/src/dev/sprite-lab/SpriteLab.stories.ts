import type { Meta, StoryObj } from '@storybook/svelte-vite';

import { ANIMATION_NAMES } from '../../assets/animations';
import { SPRITE_IDS } from '../../assets/manifest';
import SpriteLab from './SpriteLab.svelte';

const meta = {
  title: 'Sprites/Sprite Lab',
  component: SpriteLab,
  args: {
    character: 'ox',
    animation: 'idle',
    zoom: 2,
    facing: 1,
    background: 'court',
    showHitbox: true,
    playing: true,
    speed: 1,
    frame: 0,
    loopAll: true,
  },
  argTypes: {
    character: { control: 'select', options: SPRITE_IDS },
    animation: { control: 'select', options: ['all', ...ANIMATION_NAMES] },
    zoom: {
      control: 'inline-radio',
      options: [1, 2, 4],
      description: 'Multiplier on game scale (1 = as in a match)',
    },
    facing: {
      control: 'inline-radio',
      options: [1, -1],
      description: '1 = left-hand player (faces right), -1 = right-hand player',
    },
    background: { control: 'inline-radio', options: ['court', 'dark', 'light', 'checker'] },
    showHitbox: { description: 'Sim hitbox (dive hitbox on dive tags), ground line, anchor' },
    playing: { description: 'Pause to step through frames with the frame control' },
    speed: { control: { type: 'range', min: 0.1, max: 2, step: 0.1 } },
    frame: {
      control: { type: 'number', min: 0, max: 5, step: 1 },
      description: 'Shown while paused',
    },
    loopAll: {
      description: 'Replay one-shot animations (spike, dive…) instead of holding the last frame',
    },
  },
} satisfies Meta<typeof SpriteLab>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ox: Story = { args: { character: 'ox' } };

export const Snake: Story = { args: { character: 'snake' } };

export const Rabbit: Story = { args: { character: 'rabbit' } };

export const Dragon: Story = { args: { character: 'dragon' } };

export const Rat: Story = { args: { character: 'rat' } };

export const Horse: Story = { args: { character: 'horse' } };

export const Goat: Story = { args: { character: 'goat' } };

export const Rooster: Story = { args: { character: 'rooster' } };

export const Tiger: Story = { args: { character: 'tiger' } };

export const Monkey: Story = { args: { character: 'monkey' } };

export const Pig: Story = { args: { character: 'pig' } };

export const Dog: Story = { args: { character: 'dog' } };

export const OxAllAnimations: Story = {
  name: 'Ox · all animations',
  args: { character: 'ox', animation: 'all', zoom: 1 },
};

export const SnakeAllAnimations: Story = {
  name: 'Snake · all animations',
  args: { character: 'snake', animation: 'all', zoom: 1 },
};

export const RabbitAllAnimations: Story = {
  name: 'Rabbit · all animations',
  args: { character: 'rabbit', animation: 'all', zoom: 1 },
};

export const DragonAllAnimations: Story = {
  name: 'Dragon · all animations',
  args: { character: 'dragon', animation: 'all', zoom: 1 },
};

export const RatAllAnimations: Story = {
  name: 'Rat · all animations',
  args: { character: 'rat', animation: 'all', zoom: 1 },
};

export const HorseAllAnimations: Story = {
  name: 'Horse · all animations',
  args: { character: 'horse', animation: 'all', zoom: 1 },
};

export const GoatAllAnimations: Story = {
  name: 'Goat · all animations',
  args: { character: 'goat', animation: 'all', zoom: 1 },
};

export const RoosterAllAnimations: Story = {
  name: 'Rooster · all animations',
  args: { character: 'rooster', animation: 'all', zoom: 1 },
};

export const TigerAllAnimations: Story = {
  name: 'Tiger · all animations',
  args: { character: 'tiger', animation: 'all', zoom: 1 },
};

export const MonkeyAllAnimations: Story = {
  name: 'Monkey · all animations',
  args: { character: 'monkey', animation: 'all', zoom: 1 },
};

export const PigAllAnimations: Story = {
  name: 'Pig · all animations',
  args: { character: 'pig', animation: 'all', zoom: 1 },
};

export const DogAllAnimations: Story = {
  name: 'Dog · all animations',
  args: { character: 'dog', animation: 'all', zoom: 1 },
};
