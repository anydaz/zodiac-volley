import type { Meta, StoryObj } from '@storybook/svelte-vite';

import SimCheck from './SimCheck.svelte';

const meta = {
  title: 'Dev/Sim Determinism',
  component: SimCheck,
} satisfies Meta<typeof SimCheck>;

export default meta;

export const CpuMatches: StoryObj<typeof meta> = {};
