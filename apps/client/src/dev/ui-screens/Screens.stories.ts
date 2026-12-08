import type { Meta, StoryObj } from '@storybook/svelte-vite';

import { confirm, createSelect, moveCursor } from '../../state/character-select';
import ScreenPreview from './ScreenPreview.svelte';

const meta = {
  title: 'UI/Screens',
  component: ScreenPreview,
  args: { screen: 'title' },
} satisfies Meta<typeof ScreenPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Title: Story = { args: { screen: 'title' } };
export const ModeSelect: Story = { args: { screen: 'modeSelect' } };
export const SelectVsCpu: Story = {
  args: {
    screen: 'select',
    select: confirm(moveCursor(createSelect('cpu', [0, 3]), 0, 'right'), 0),
  },
};
export const SelectVersus: Story = {
  args: {
    screen: 'select',
    mode: 'versus',
    select: confirm(createSelect('versus', [2, 2]), 1),
  },
};
export const Pause: Story = { args: { screen: 'pause' } };
export const ResultsYouWin: Story = { args: { screen: 'results', winner: 0 } };
export const ResultsVersus: Story = { args: { screen: 'results', mode: 'versus', winner: 1 } };
export const Settings: Story = { args: { screen: 'settings' } };
