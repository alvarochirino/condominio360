/**
 * Fase 13 (extensión aprobada — docs/EXTENSIONES-FASE-9.md): «Guardianes del monte» y «La tele del velatacú».
 * Estaciones de principios ambientales de ejemplo y validación de los videos curados por administración.
 */
import { BadRequestException } from '@nestjs/common';

export interface Situacion {
  texto: string;
  escena?: string;
  opciones: string[];
  correcta: number;
  explica: string;
}
export interface PrincipioData {
  icon: string;
  color: string;
  intro: string;
  situaciones: Situacion[];
}
export type VideoProvider = 'youtube' | 'vimeo' | 'archivo';
export interface CanalData {
  provider: VideoProvider;
  videoId?: string;
  fileId?: string;
  duracionSeg: number;
  miniaturaFileId?: string;
}

export const PRINCIPLE_POINTS = 10;
export const STATION_BONUS = 20;
export const GUARDIAN_BADGE = 'Guardián del monte';

/** Escenas ilustradas que ya tiene la app (`SCENES` de apps/mobile/src/green.tsx). */
export const KID_SCENES = ['plaza', 'bici', 'pool', 'night', 'trash', 'curichi', 'drop', 'tap', 'tree', 'bat', 'curve', 'share', 'sun', 'dog', 'vote'];
export const PRINCIPLE_ICONS = ['box', 'drop', 'bolt', 'tree', 'alert', 'leaf', 'home', 'star', 'kid', 'gift'];

const s = (texto: string, escena: string, opciones: string[], correcta: number, explica: string): Situacion => ({ texto, escena, opciones, correcta, explica });

/** Las 7 estaciones de ejemplo del sendero (3 situaciones cada una). */
export const DEFAULT_PRINCIPLES: { title: string; data: PrincipioData }[] = [
  {
    title: 'Reducí, reutilizá y reciclá',
    data: {
      icon: 'box',
      color: '#1d5bc9',
      intro: 'Lo que tiramos no desaparece: viaja al vertedero. Si usamos menos y separamos bien, el monte respira.',
      situaciones: [
        s('Terminaste tu jugo en botella de plástico. ¿Qué hacés?', 'trash', ['La tiro en cualquier basurero', 'La enjuago y la llevo al punto de reciclaje', 'La dejo en la plaza'], 1, 'Limpia y separada, la botella se recicla y no termina en un curichi.'),
        s('Tu mamá va al súper. ¿Qué le recordás llevar?', 'share', ['Bolsas de tela', 'Nada, que le den bolsitas', 'Una bolsa por cada cosa'], 0, 'Las bolsas reutilizables evitan cientos de bolsitas al año.'),
        s('Tenés cuadernos con hojas en blanco del año pasado.', 'plaza', ['Los tiro', 'Uso las hojas pa’ dibujar y hacer borradores', 'Los quemo'], 1, 'Reutilizar es más fácil que reciclar: el papel ya está hecho.'),
      ],
    },
  },
  {
    title: 'Cuidá el agua',
    data: {
      icon: 'drop',
      color: '#0b7a96',
      intro: 'El agua del pozo y del río no es infinita. Cada gota cuenta, sobre todo en tiempo seco.',
      situaciones: [
        s('Te estás cepillando los dientes.', 'tap', ['Dejo la pila abierta', 'Cierro la pila mientras me cepillo', 'Me cepillo bajo la ducha'], 1, 'Cerrar la pila ahorra hasta 12 litros cada vez.'),
        s('Ves una pila del jardín que gotea sin parar.', 'drop', ['Le aviso a un adulto o a administración', 'No es mío, no importa', 'La abro más'], 0, 'Una fuga chiquita puede perder miles de litros al mes.'),
        s('Hace calor y querés jugar con agua.', 'pool', ['Uso la manguera una hora', 'Juego en la piscina del condominio en su horario', 'Lleno baldes y los tiro'], 1, 'Jugar donde corresponde cuida el agua de todos.'),
      ],
    },
  },
  {
    title: 'Ahorrá energía',
    data: {
      icon: 'bolt',
      color: '#b88300',
      intro: 'La luz y el aire acondicionado usan energía. Menos derroche, menos humo en el aire.',
      situaciones: [
        s('Salís de tu cuarto pa’ jugar afuera.', 'night', ['Dejo la luz y la tele prendidas', 'Apago la luz y la tele', 'Prendo también el aire'], 1, 'Apagar lo que no usás es el ahorro más fácil.'),
        s('El aire está prendido y la ventana abierta.', 'sun', ['Cierro la ventana o apago el aire', 'Lo pongo más frío', 'No pasa nada'], 0, 'Con la ventana abierta el aire trabaja el doble y gasta más.'),
        s('El condominio tiene paneles solares en el techo. ¿Pa’ qué sirven?', 'sun', ['Pa’ dar sombra', 'Pa’ hacer energía con el sol', 'Son adornos'], 1, 'El sol cruceño da energía limpia casi todo el año.'),
      ],
    },
  },
  {
    title: 'Cuidá los árboles nativos',
    data: {
      icon: 'tree',
      color: '#18764a',
      intro: 'El toborochi, el cupesí y el motacú son del monte cruceño: dan sombra, frutos y casa a los animales.',
      situaciones: [
        s('Un amigo quiere arrancar la corteza de un toborochi.', 'tree', ['Lo ayudo', 'Le explico que lo lastima y no lo hacemos', 'Miro nomás'], 1, 'La corteza protege al árbol, como nuestra piel.'),
        s('¿Qué árbol tiene la panza gorda pa’ guardar agua?', 'tree', ['El toborochi', 'El pino', 'La palmera de plástico'], 0, 'El toborochi guarda agua en su tronco pa’ los meses secos.'),
        s('Hay un plantín nuevo en el parque.', 'curichi', ['Lo riego y no lo piso', 'Juego a la pelota encima', 'Lo saco pa’ mi casa'], 0, 'Un plantín cuidado hoy es sombra pa’ todos mañana.'),
      ],
    },
  },
  {
    title: 'No quemés',
    data: {
      icon: 'alert',
      color: '#c03a22',
      intro: 'El chaqueo y la quema de basura llenan de humo la ciudad y pueden empezar incendios en el monte.',
      situaciones: [
        s('Tu vecino quema hojas en el patio. ¿Qué hacés?', 'trash', ['Le aviso a un adulto pa’ que hable con él', 'Le llevo más hojas', 'Nada'], 0, 'Las hojas sirven pa’ compost; quemarlas ensucia el aire que respiramos.'),
        s('¿Qué hacemos con las hojas secas del jardín?', 'tree', ['Las quemamos', 'Compost o al punto verde', 'Al río'], 1, 'Convertidas en compost alimentan las plantas.'),
        s('Ves humo saliendo de un terreno baldío.', 'curve', ['Me acerco a mirar', 'Le aviso a un adulto o al guardia', 'Le tiro piedras'], 1, 'Avisar rápido puede evitar un incendio grande. Los bomberos son el 119.'),
      ],
    },
  },
  {
    title: 'Respetá a los animales',
    data: {
      icon: 'leaf',
      color: '#cf3d84',
      intro: 'Pájaros, ardillas, perezosos y mascotas comparten el barrio con nosotros.',
      situaciones: [
        s('Encontrás un pichón caído del nido.', 'tree', ['Lo llevo a mi casa', 'Le aviso a un adulto y no lo toco', 'Lo pateo'], 1, 'Un adulto sabe si hay que devolverlo al nido o llamar a quien lo cuide.'),
        s('Sacás a pasear a tu perro por las áreas comunes.', 'dog', ['Con correa y levanto lo que ensucia', 'Suelto, que corra', 'Lo dejo en la piscina'], 0, 'Con correa y bolsita todos disfrutan el parque.'),
        s('Ves a unos chicos tirándole piedras a un gato.', 'plaza', ['Me sumo', 'Les digo que no y aviso a un adulto', 'Me río'], 1, 'Los animales sienten dolor y miedo como nosotros.'),
      ],
    },
  },
  {
    title: 'Lo común es de todos',
    data: {
      icon: 'home',
      color: '#5b3fa0',
      intro: 'La plaza, la piscina y los pasillos son de todos los vecinos: si los cuidamos, duran más.',
      situaciones: [
        s('Terminaste de jugar en la plaza y quedaron envoltorios.', 'plaza', ['Los dejo, alguien limpia', 'Los junto y los tiro al basurero', 'Los escondo en el pasto'], 1, 'Dejar el lugar como lo encontraste es cosa de buenos vecinos.'),
        s('Querés usar la cancha y hay otros chicos esperando.', 'share', ['Juego todo el día', 'Nos turnamos o jugamos juntos', 'Los echo'], 1, 'Turnarse hace que todos puedan jugar.'),
        s('Vas en bici por el condominio.', 'bici', ['Despacio y con cuidado de los peatones', 'Lo más rápido posible', 'Por los jardines'], 0, 'Despacio cuidás a los abuelos, a los más chicos y a las plantas.'),
      ],
    },
  },
];

const str = (v: unknown, max = 400) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** Valida una estación de principios (lo que la app necesita para mostrarla). */
export function checkPrincipio(data: Record<string, unknown>) {
  if (!str(data.intro, 400)) throw new BadRequestException('Agregá la introducción de la estación');
  if (!PRINCIPLE_ICONS.includes(String(data.icon))) throw new BadRequestException('Ícono de la estación inválido');
  if (typeof data.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(data.color)) throw new BadRequestException('Color inválido (formato #rrggbb)');
  const sit = data.situaciones;
  if (!Array.isArray(sit) || sit.length < 3 || sit.length > 5) throw new BadRequestException('La estación necesita de 3 a 5 situaciones');
  for (const x of sit as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || !str(x.texto, 240)) throw new BadRequestException('Cada situación necesita su texto');
    if (x.escena !== undefined && x.escena !== null && !KID_SCENES.includes(String(x.escena))) throw new BadRequestException('Escena inválida');
    const o = x.opciones;
    if (!Array.isArray(o) || o.length < 2 || o.length > 4 || !o.every((v) => str(v, 120))) throw new BadRequestException('Cada situación necesita de 2 a 4 opciones');
    if (typeof x.correcta !== 'number' || !Number.isInteger(x.correcta) || x.correcta < 0 || x.correcta >= o.length) throw new BadRequestException('Opción correcta inválida');
    if (!str(x.explica, 300)) throw new BadRequestException('Explicá por qué es la correcta');
  }
}

/**
 * Extrae el id de un video de YouTube o Vimeo. Sólo se aceptan videos sueltos:
 * youtube.com/watch?v=, youtu.be/, youtube.com/shorts/ y vimeo.com/<n>. Listas, canales y otros dominios no.
 */
export function parseVideoUrl(raw: string): { provider: 'youtube' | 'vimeo'; videoId: string } {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    throw new BadRequestException('Pegá el enlace completo del video (https://…)');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new BadRequestException('Enlace inválido');
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  const yt = /^[A-Za-z0-9_-]{11}$/;
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.searchParams.has('list') && !u.searchParams.has('v')) throw new BadRequestException('Las listas de reproducción no se aceptan: pegá un video');
    const id = u.pathname === '/watch' ? u.searchParams.get('v') : /^\/(shorts|embed)\/([^/]+)$/.exec(u.pathname)?.[2];
    if (id && yt.test(id)) return { provider: 'youtube', videoId: id };
    throw new BadRequestException('Sólo se aceptan videos de YouTube (no canales ni listas)');
  }
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1);
    if (yt.test(id)) return { provider: 'youtube', videoId: id };
    throw new BadRequestException('Enlace de YouTube inválido');
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = /^\/(?:video\/)?(\d{5,12})\/?$/.exec(u.pathname)?.[1];
    if (id) return { provider: 'vimeo', videoId: id };
    throw new BadRequestException('Sólo se aceptan videos de Vimeo (vimeo.com/123456)');
  }
  throw new BadRequestException('Sólo se aceptan videos de YouTube o Vimeo, o un MP4 propio');
}

/** Miniatura pública del proveedor (Vimeo no tiene URL directa: la app dibuja su propia tarjeta). */
export const videoThumb = (d: CanalData) => (d.provider === 'youtube' && d.videoId ? `https://i.ytimg.com/vi/${d.videoId}/hqdefault.jpg` : null);
