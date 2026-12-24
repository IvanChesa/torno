/**
 * Los materiales del aparato (PLAN §4.6; DISENO.md §7, dirección «Marfil» de la fase 11):
 * `MeshPhysicalMaterial` con las texturas procedurales del lacado, del vinilo y del moleteado. Los
 * colores se escriben en sRGB; `three` los pasa a lineal. Los pilotos tienen un material cada uno:
 * su luz depende del estado de su capa.
 */
import {
  Color,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector2,
  type Material,
  type Texture,
} from 'three';
import { LAYER_COUNT } from '../../instrument';
import { PALETTE } from './palette';
import { ceramicTextures, grooveTextures, knurlTexture } from './textures';

export interface InstrumentMaterials {
  /** Aluminio lacado en marfil: el cuerpo y la cubierta. */
  readonly body: MeshPhysicalMaterial;
  /** El vinilo: negro y casi mate, con surcos (color y rugosidad a lo largo del radio). */
  readonly vinyl: MeshPhysicalMaterial;
  /** Grafito: el plato del disco, el zócalo y las patas. */
  readonly graphite: MeshStandardMaterial;
  /** Papel marfil: la arandela del brazo. */
  readonly label: MeshStandardMaterial;
  /** La etiqueta del disco: del mismo papel y, con una canción puesta, cobalto (la pose). */
  readonly discLabel: MeshStandardMaterial;
  /** La marca de la etiqueta, casi del color del papel; sobre el cobalto, crema. */
  readonly labelMark: MeshStandardMaterial;
  /**
   * Aluminio torneado (cepillado en círculo, con colores por vértice): las tapas de los diales, el
   * eje del disco, la base y la cabeza del brazo.
   */
  readonly aluminium: MeshPhysicalMaterial;
  /** Aluminio moleteado: el faldón de los diales y el canto de la rueda. */
  readonly knurl: MeshPhysicalMaterial;
  /** Aluminio liso: la barra y el contrapeso del brazo, el poste de reposo. */
  readonly aluminiumPlain: MeshPhysicalMaterial;
  /** Las teclas, de plástico cobalto con algo de barniz. */
  readonly key: MeshPhysicalMaterial;
  readonly felt: MeshStandardMaterial;
  readonly screen: MeshPhysicalMaterial;
  /** Lo impreso en la cubierta («TORNO» y los números), en la tinta del aparato. */
  readonly print: MeshStandardMaterial;
  /** Un piloto por capa (en la raya de su dial). */
  readonly pilots: readonly MeshStandardMaterial[];
  /** El piloto de grabar: el icono de su tecla, crema apagado y rojo encendido. */
  readonly ledRecord: MeshStandardMaterial;
  /** El anillo de luz alrededor del dial de la capa elegida. */
  readonly selection: MeshStandardMaterial;
  readonly recess: MeshStandardMaterial;
  /** La placa de dentro (solo se ve al despiezar). */
  readonly board: MeshStandardMaterial;
}

/** El tamaño de las texturas en mosaico del lacado (según la calidad). */
export interface MaterialOptions {
  readonly grainSize: number;
}

/**
 * Un piloto, apagado: del color de lo que lo rodea (`off`: la raya del dial o el icono de la tecla) y
 * sin luz (revisión de estrategia, punto 4: solo se ve encendido). La pose le pone color y luz.
 */
function pilot(name: string, hex: string, off: string): MeshStandardMaterial {
  return new MeshStandardMaterial({
    name,
    color: off,
    emissive: hex,
    emissiveIntensity: 0,
    roughness: 0.3,
  });
}

export function createMaterials({ grainSize }: MaterialOptions): InstrumentMaterials {
  // El grano de la cerámica de antes, muy suave, es la piel de naranja del lacado.
  const grain = ceramicTextures(grainSize);
  const grooves = grooveTextures();
  const knurl = knurlTexture();
  return {
    body: new MeshPhysicalMaterial({
      name: 'aluminio marfil',
      color: PALETTE.body,
      metalness: 0,
      roughness: 0.52,
      roughnessMap: grain.roughness,
      normalMap: grain.normal,
      normalScale: new Vector2(0.18, 0.18),
      // Un barniz fino: el canto redondeado recoge una línea de luz, como el aluminio lacado.
      clearcoat: 0.25,
      clearcoatRoughness: 0.35,
    }),
    vinyl: new MeshPhysicalMaterial({
      name: 'vinilo',
      // Refleja poco: visto desde arriba (el móvil), la luz del techo del estudio lo dejaba gris; en
      // el escritorio, negro (fase 13). La poca luz que daba ese reflejo la pone el color, sin tono.
      color: new Color(PALETTE.vinyl).offsetHSL(0, -1, 0).multiplyScalar(6.5),
      map: grooves.color,
      metalness: 0,
      roughness: 0.32,
      roughnessMap: grooves.roughness,
      specularIntensity: 0.15,
      // Sin brillo anisótropo: el reflejo del estudio se partía en radios, uno por cada segmento del
      // torneado. Los surcos finos los dibuja la textura, y el reflejo se parte en anillos suaves:
      // también el del barniz, que lleva la misma rugosidad de los surcos.
      clearcoat: 0.1,
      clearcoatRoughness: 0.42,
      clearcoatRoughnessMap: grooves.roughness,
    }),
    graphite: new MeshStandardMaterial({
      name: 'grafito',
      color: PALETTE.graphite,
      roughness: 0.62,
    }),
    label: new MeshStandardMaterial({ name: 'papel', color: PALETTE.label, roughness: 0.8 }),
    discLabel: new MeshStandardMaterial({
      name: 'etiqueta',
      color: PALETTE.label,
      roughness: 0.8,
    }),
    labelMark: new MeshStandardMaterial({
      name: 'marca de la etiqueta',
      color: PALETTE.labelMark,
      roughness: 0.8,
    }),
    aluminium: new MeshPhysicalMaterial({
      name: 'aluminio torneado',
      color: PALETTE.aluminium,
      vertexColors: true,
      metalness: 1,
      roughness: PALETTE.aluminiumRoughness,
      anisotropy: 0.6,
    }),
    knurl: new MeshPhysicalMaterial({
      name: 'aluminio moleteado',
      // Las estrías recogen sombra: algo más oscuro que el aluminio liso.
      color: new Color(PALETTE.aluminium).multiplyScalar(0.8),
      metalness: 1,
      roughness: PALETTE.aluminiumRoughness + 0.08,
      normalMap: knurl,
    }),
    aluminiumPlain: new MeshPhysicalMaterial({
      name: 'aluminio liso',
      color: PALETTE.aluminium,
      metalness: 1,
      roughness: PALETTE.aluminiumRoughness - 0.04,
    }),
    key: new MeshPhysicalMaterial({
      name: 'tecla',
      color: PALETTE.key,
      metalness: 0,
      roughness: 0.38,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    }),
    felt: new MeshStandardMaterial({ name: 'fieltro', color: PALETTE.felt, roughness: 1 }),
    screen: new MeshPhysicalMaterial({
      name: 'pantalla',
      color: PALETTE.screen,
      metalness: 0,
      // Un cristal sin apenas reflejos: con el de antes, en «Controles» la luz del techo tapaba el
      // texto (fase 13).
      roughness: 0.2,
      specularIntensity: 0.2,
      clearcoat: 0.06,
      emissive: new Color(1, 1, 1),
      emissiveIntensity: 1,
    }),
    print: new MeshStandardMaterial({
      name: 'cubierta impresa',
      color: PALETTE.ink,
      roughness: 0.6,
      transparent: true,
      depthWrite: false,
      // Encima de la cubierta sin pelearse con ella por la profundidad.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    pilots: Array.from({ length: LAYER_COUNT }, (_, i) =>
      pilot(`piloto ${i + 1}`, PALETTE.pilot, PALETTE.recess),
    ),
    ledRecord: pilot('piloto de grabar', PALETTE.ledRecord, PALETTE.keyInk),
    selection: new MeshStandardMaterial({
      name: 'capa elegida',
      color: new Color(PALETTE.selection).multiplyScalar(0.6),
      emissive: PALETTE.selection,
      emissiveIntensity: 1.1,
      roughness: 0.4,
    }),
    recess: new MeshStandardMaterial({ name: 'hueco', color: PALETTE.recess, roughness: 0.9 }),
    board: new MeshStandardMaterial({ name: 'placa', color: PALETTE.board, roughness: 0.7 }),
  };
}

/** Todos los materiales, en una lista (para liberarlos con las piezas). */
export function materialList(materials: InstrumentMaterials): Material[] {
  return Object.values(materials).flatMap((value: Material | readonly Material[]) =>
    Array.isArray(value) ? [...(value as readonly Material[])] : [value as Material],
  );
}

/** Todas las texturas de los materiales (para filtrarlas mejor y medirlas). */
export function materialTextures(materials: InstrumentMaterials): Texture[] {
  const found = new Set<Texture>();
  for (const material of materialList(materials)) {
    for (const property of Object.values(material)) {
      if ((property as Partial<Texture> | null)?.isTexture) found.add(property as Texture);
    }
  }
  return [...found];
}
