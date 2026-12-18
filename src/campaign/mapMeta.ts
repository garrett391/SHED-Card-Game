/**
 * Campaign map scene metadata — one entry per preset in PRESET_ORDER.
 *
 * This is presentation-only: the icon, colour and tagline give each node
 * its identity on the map. The icons are small pixel sprites drawn by
 * scripts/map/build_overworld.py (ICONS) into assets/map/icons/.
 *
 * Taglines are shown only once a node is UNLOCKED; locked nodes show an
 * unlock hint instead (rule discovery is part of the campaign's reveal —
 * same choice as the setup screen).
 */
import type { ImageSourcePropType } from 'react-native';

export interface MapScene {
  /** The marker's picture once unlocked; without one it shows a plain card back. */
  icon?: ImageSourcePropType;
  /** Node accent when unlocked. Locked nodes ignore this and render dark. */
  color: string;
  /** One-line scene-setter under the node name. */
  tagline: string;
}

export const MAP_SCENES: Record<string, MapScene> = {
  'jake-classic': {
    icon: require('../../assets/map/icons/jake-classic.png'),
    color: '#f4c430', // table gold — where it all began
    tagline: 'The table where it all began.',
  },
  'the-spreading': {
    icon: require('../../assets/map/icons/the-spreading.png'),
    color: '#8fa9c9', // moonlit road — the disciples set out
    tagline: 'Carry the teachings to a town that has never known the game.',
  },
  'justins-schism': {
    icon: require('../../assets/map/icons/justins-schism.png'),
    color: '#8e6fc0',
    tagline: 'The heretics play by harder rules.',
  },
  'super-tens': {
    icon: require('../../assets/map/icons/super-tens.png'),
    color: '#e2712e',
    tagline: 'Nothing stops the burn.',
  },
  'the-pass': {
    icon: require('../../assets/map/icons/the-pass.png'),
    color: '#c2703a',
    tagline: 'Bandits hold the canyon. Mind your 7s.',
  },
  'chaos-shed': {
    icon: require('../../assets/map/icons/chaos-shed.png'),
    color: '#8e44ad',
    tagline: 'Two jokers, two twins, no sense at all.',
  },
  'second-schism': {
    icon: require('../../assets/map/icons/second-schism.png'),
    color: '#a83246',
    tagline: 'Justin is back, and he has burned every 8.',
  },
  'the-council': {
    icon: require('../../assets/map/icons/the-council.png'),
    color: '#5b6fa8',
    tagline: 'Every schism, one table.',
  },
};

/** Fallback for presets without an entry (future-proofing). */
export const DEFAULT_SCENE: MapScene = {
  color: '#f4c430',
  tagline: '',
};