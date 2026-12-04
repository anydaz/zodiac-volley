<script lang="ts">
  import { parseCpuMatchFixtures, playCpuMatch } from '@zodiac/sim';
  import cpuMatches from '@zodiac/sim/fixtures/cpu-matches.json';
  import { onMount } from 'svelte';

  // PLAN P1.9: the same CPU-vs-CPU matches the Node tests pin, played in this browser.
  // e2e/sim-determinism.spec.ts reads the result; a mismatch means the sim isn't deterministic.

  type Row = {
    name: string;
    expected: number;
    actual: number | null;
    frames: number | null;
    ms: number | null;
  };

  const fixtures = parseCpuMatchFixtures(cpuMatches);
  let rows: Row[] = $state(
    fixtures.map((f) => ({
      name: `${f.config.characters[0]} vs ${f.config.characters[1]} (seed ${f.config.seed})`,
      expected: f.hash,
      actual: null,
      frames: null,
      ms: null,
    })),
  );
  let isDone = $state(false);
  const allMatch = $derived(isDone && rows.every((r) => r.actual === r.expected));

  onMount(() => {
    // Let the table paint before the matches run (~100 ms in total).
    const timer = setTimeout(() => {
      fixtures.forEach((f, i) => {
        const start = performance.now();
        const { state, hash } = playCpuMatch(f.config);
        const row = rows[i];
        if (row) {
          row.actual = hash;
          row.frames = state.frame;
          row.ms = Math.round(performance.now() - start);
        }
      });
      isDone = true;
    }, 0);
    return () => clearTimeout(timer);
  });
</script>

<section data-status={isDone ? (allMatch ? 'match' : 'mismatch') : 'running'}>
  <h1>Sim determinism: browser vs Node</h1>
  <p>
    {#if !isDone}
      Playing CPU-vs-CPU matches…
    {:else if allMatch}
      ✓ Every match ends on the hash recorded in Node.
    {:else}
      ✗ Some matches end on a different hash than in Node: the sim is not deterministic.
    {/if}
  </p>
  <table>
    <thead>
      <tr><th>Match</th><th>Frames</th><th>Node hash</th><th>Browser hash</th><th>Time</th></tr>
    </thead>
    <tbody>
      {#each rows as row (row.name)}
        <tr data-testid="sim-row" data-expected={row.expected} data-actual={row.actual ?? ''}>
          <td>{row.name}</td>
          <td>{row.frames ?? '…'}</td>
          <td><code>{row.expected}</code></td>
          <td><code>{row.actual ?? '…'}</code></td>
          <td>{row.ms === null ? '…' : `${row.ms} ms`}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</section>

<style>
  section {
    font-family: system-ui, sans-serif;
    padding: 16px;
  }
  table {
    border-collapse: collapse;
  }
  th,
  td {
    padding: 4px 12px;
    text-align: left;
    border-bottom: 1px solid #ddd;
  }
  [data-status='match'] p {
    color: #1a7f37;
  }
  [data-status='mismatch'] p {
    color: #cf222e;
  }
</style>
