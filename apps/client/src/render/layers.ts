import { Container } from 'pixi.js';

/**
 * Z-order of the whole game, back to front, defined only here (frontend.md → Rendering).
 * `world` shakes; `hud` doesn't.
 */
export type Layers = {
  readonly root: Container;
  /** Everything that moves with screen shake. */
  readonly world: Container;
  readonly court: Container;
  readonly beams: Container;
  readonly players: Container;
  readonly ball: Container;
  readonly weather: Container;
  readonly particles: Container;
  readonly popups: Container;
  /** Dev-only hitbox overlay, above everything in the world. */
  readonly debug: Container;
  readonly hud: Container;
};

export function createLayers(): Layers {
  const root = new Container();
  const world = new Container();
  const layers: Layers = {
    root,
    world,
    court: new Container(),
    beams: new Container(),
    players: new Container(),
    ball: new Container(),
    weather: new Container(),
    particles: new Container(),
    popups: new Container(),
    debug: new Container(),
    hud: new Container(),
  };
  world.addChild(
    layers.court,
    layers.beams,
    layers.players,
    layers.ball,
    layers.weather,
    layers.particles,
    layers.popups,
    layers.debug,
  );
  root.addChild(world, layers.hud);
  return layers;
}
