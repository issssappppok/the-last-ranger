import { BN, Biome } from './biome';
import { Cave } from './caves';
import { Nav } from './nav';
import { Solids, Struct, buildStructures } from './structures';
import { Progress, Terrain } from './terrain';
import { Trees } from './trees';
/** Everything about the valley that comes from the seed. */
export class World {
  terrain: Terrain; biome: Biome; trees: Trees; structs: Struct[]; solids: Solids; caves: Cave[]; nav: Nav;
  constructor(public seed: number, progress: Progress = () => {}, lazy = false) { if (!lazy) for (const [p, l] of this.stages()) progress(p, l); }
  /** The same work in steps, so a loading screen can breathe between them. */
  *stages(): Generator<[number, string]> {
    const seed = this.seed; this.terrain = new Terrain(seed, undefined, true); for (const [p, l] of this.terrain.stages()) yield [p * 0.6, l]; yield [0.6, 'Sowing the understorey']; this.biome = new Biome(this.terrain, true); for (const p of this.biome.stages()) yield [0.6 + 0.22 * p, 'Sowing the understorey']; yield [0.82, 'Growing old trees']; this.trees = new Trees(this.terrain, this.biome, seed);
    yield [0.9, 'Raising roofs']; this.structs = buildStructures(this.terrain); this.solids = new Solids(this.structs); this.caves = [new Cave('cellars', this.solids.byId.cellars)]; this.nav = new Nav(this.terrain); this.first = { dyn: this.biome.dyn.slice(), canopy: this.biome.canopy.slice(), flags: this.trees.flags.slice(0, this.trees.n), stumps: this.trees.stumps.length }; yield [1, 'The valley is there'];
  }
  first: { dyn: Uint8Array; canopy: Uint8Array; flags: Uint8Array; stumps: number };
  /** Back to the first morning: felled trees stand, paths close, doors shut. */
  reset() { this.biome.dyn.set(this.first.dyn); this.biome.canopy.set(this.first.canopy); this.biome.canDirty(0, BN - 1); this.biome.carry = 0; this.biome.redo = null; this.biome.dirtyRows = [0, BN - 1]; this.biome.dynVersion++; this.trees.flags.set(this.first.flags); this.trees.stumps.length = this.first.stumps; this.trees.version++; this.solids.off.clear(); this.solids.open.clear(); }
  caveAt(x: number, y: number, z: number): Cave | null { for (const c of this.caves) if (c.inside(x, y, z)) return c; return null; }
}
