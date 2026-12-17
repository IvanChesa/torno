/**
 * El anillo de luz del control enfocado o bajo el puntero (PLAN §4.7: el foco y el *hover* del
 * elemento HTML se ven también en 3D). Son dos aros finos alrededor de la huella de la pieza: el de
 * dentro, cobalto (`--instrument-focus`), y uno crema por fuera, para que se vea igual sobre el
 * marfil que sobre el vinilo negro (DISENO.md §7). Va en la cubierta o, si la pieza está sobre el
 * disco (el fieltro del brazo, el propio disco), a la altura del vinilo.
 */
import { Group, Mesh, MeshBasicMaterial, TorusGeometry, type BufferGeometry } from 'three';
import {
  ARM,
  armHead,
  DECK_HEIGHT,
  DISC,
  DISC_OUTER_RADIUS,
  DISC_TOP,
  KEY,
  onVinyl,
  PLACEMENTS,
  type ControlId,
  type Point,
} from '../../instrument';
import { PALETTE } from '../materials/palette';
import { MM } from './geometry';

/** Lo que se separa el aro de la huella de la pieza, y su grosor, en mm. */
const GAP = 3.5;
const TUBE = 0.65;
/** El aro crema: por fuera del cobalto, algo más grueso. */
const HALO_OFFSET = 1.2;
const HALO_TUBE = 0.8;
/** Por encima de la superficie en la que va, en mm. */
const LIFT = 0.6;

/** El radio del aro de cada control (el cobalto), en mm. */
export function highlightRadius(id: ControlId): number {
  switch (id) {
    case 'disc':
      return DISC_OUTER_RADIUS + GAP;
    case 'arm':
      return ARM.headRadius + GAP;
    case 'play':
    case 'record':
    case 'undo':
      return Math.hypot(KEY.width / 2, KEY.depth / 2) + 2;
    default:
      return PLACEMENTS[id].footprint + GAP;
  }
}

/** El centro del aro, en mm sobre la cubierta (el del brazo, donde está su fieltro). */
export function highlightCenter(id: ControlId, armValue: number): Point {
  if (id === 'disc') return DISC.center;
  if (id === 'arm') return armHead(armValue);
  const { x, z } = PLACEMENTS[id];
  return { x, z };
}

/** La altura del aro sobre la mesa, en mm: la del vinilo si va sobre él. */
export function highlightHeight(id: ControlId, armValue: number): number {
  const onDisc = id === 'arm' && onVinyl(armHead(armValue));
  return DECK_HEIGHT + (onDisc ? DISC_TOP : 0) + LIFT;
}

export class Highlight {
  /** Los dos aros, juntos. */
  readonly mesh: Group;
  readonly #ring: Mesh;
  readonly #halo: Mesh;
  readonly #segments: number;
  #id: ControlId | null = null;
  #radius = 0;

  constructor(segments: number) {
    this.#segments = segments;
    this.#ring = new Mesh(
      new TorusGeometry(1, TUBE * MM, 6, 8),
      new MeshBasicMaterial({ name: 'resaltado', color: PALETTE.focus, toneMapped: false }),
    );
    this.#halo = new Mesh(
      new TorusGeometry(1, HALO_TUBE * MM, 6, 8),
      new MeshBasicMaterial({
        name: 'resaltado (halo)',
        color: PALETTE.focusHalo,
        toneMapped: false,
      }),
    );
    this.mesh = new Group();
    this.mesh.name = 'resaltado';
    this.mesh.add(this.#halo, this.#ring);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = (DECK_HEIGHT + LIFT) * MM;
    this.mesh.visible = false;
  }

  get id(): ControlId | null {
    return this.#id;
  }

  /** Pone el aro en un control (o lo quita); dice si ha cambiado algo que se ve. */
  set(id: ControlId | null, armValue: number): boolean {
    if (id === null) {
      const changed = this.mesh.visible;
      this.#id = null;
      this.mesh.visible = false;
      return changed;
    }
    const radius = highlightRadius(id);
    const center = highlightCenter(id, armValue);
    const x = center.x * MM;
    const z = center.z * MM;
    const y = highlightHeight(id, armValue) * MM;
    const same =
      this.mesh.visible &&
      this.#id === id &&
      this.mesh.position.x === x &&
      this.mesh.position.y === y &&
      this.mesh.position.z === z;
    if (same) return false;
    if (radius !== this.#radius) {
      const segments = Math.min(256, Math.max(48, Math.round(this.#segments * (radius / 20))));
      const swap = (mesh: Mesh, geometry: BufferGeometry) => {
        mesh.geometry.dispose();
        mesh.geometry = geometry;
      };
      swap(this.#ring, new TorusGeometry(radius * MM, TUBE * MM, 6, segments));
      swap(this.#halo, new TorusGeometry((radius + HALO_OFFSET) * MM, HALO_TUBE * MM, 6, segments));
      this.#radius = radius;
    }
    this.#id = id;
    this.mesh.position.set(x, y, z);
    this.mesh.visible = true;
    return true;
  }

  dispose(): void {
    for (const mesh of [this.#ring, this.#halo]) {
      mesh.geometry.dispose();
      (mesh.material as MeshBasicMaterial).dispose();
    }
  }
}
