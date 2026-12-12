// Only visual preferences live here. No changes to growth, evidence or domain IDs.
export const settings = {
  dawn: {
    name: '云岭晨曦',
    sky: ['#427d91', '#b3dbd7', '#ffe4aa'],
    haze: '#ffedbd',
    ridge: '#356165',
    sun: '#fff1b4',
    light: '#fff0c4',
    fill: '#e6f4ff',
    grass: '#82a846',
    flower: '#fff2cb',
    rock: '#75694b',
    shadow: '#182e26',
    orb: [0.18, 0.88],
    night: false
  },
  lake: {
    name: '落霞镜湖',
    sky: ['#55456e', '#ee8984', '#ffc474'],
    haze: '#ffc288',
    ridge: '#493655',
    sun: '#ffe88d',
    light: '#ffbf74',
    fill: '#ffd3df',
    grass: '#c48c40',
    flower: '#ffd988',
    rock: '#805346',
    shadow: '#342432',
    orb: [0.81, 0.63],
    night: false
  },
  moon: {
    name: '月夜萤谷',
    sky: ['#080e2d', '#2a4e86', '#47aec3'],
    haze: '#82c6d5',
    ridge: '#092645',
    sun: '#c8f9ff',
    light: '#a9ddff',
    fill: '#9fbefa',
    grass: '#1d8175',
    flower: '#61ffe8',
    rock: '#405064',
    shadow: '#07142a',
    orb: [0.19, 0.81],
    night: true
  },
  bamboo: {
    name: '竹林听雨',
    sky: ['#123137', '#477e76', '#a4c9bc'],
    haze: '#b3d8bf',
    ridge: '#133d38',
    sun: '#d2ffee',
    light: '#d6fff6',
    fill: '#b7dedf',
    grass: '#4c844b',
    flower: '#a7c6f1',
    rock: '#485d59',
    shadow: '#0c281f',
    orb: [0.35, 0.91],
    night: false
  },
  snow: {
    name: '极光雪境',
    sky: ['#0a143c', '#245685', '#edc3e4'],
    haze: '#bbccf4',
    ridge: '#223656',
    sun: '#fff3f8',
    light: '#bee9ff',
    fill: '#bdc8ff',
    grass: '#d4e9fe',
    flower: '#ecfaff',
    rock: '#55637d',
    shadow: '#22385c',
    orb: [0.81, 0.8],
    night: true
  }
} as const

export const species = {
  oak: {
    name: '苍翠古栎',
    bark: '#896044',
    shade: '#0c4232',
    half: '#45952e',
    sun: '#dfed68',
    width: 1,
    height: 1,
    girth: 1.1
  },
  cherry: {
    name: '云霞樱',
    bark: '#663f42',
    shade: '#91385e',
    half: '#f98fae',
    sun: '#fff2f3',
    width: 1.05,
    height: 0.94,
    girth: 0.84
  },
  maple: {
    name: '丹霞枫',
    bark: '#67443a',
    shade: '#780d25',
    half: '#e83214',
    sun: '#ffac32',
    width: 1.02,
    height: 0.98,
    girth: 0.89
  },
  ginkgo: {
    name: '金叶银杏',
    bark: '#856f59',
    shade: '#9b5914',
    half: '#eaba18',
    sun: '#fff489',
    width: 0.84,
    height: 1.06,
    girth: 0.91
  },
  wisteria: {
    name: '星垂紫藤',
    bark: '#696182',
    shade: '#1e234f',
    half: '#5660a4',
    sun: '#b1eef2',
    width: 1.02,
    height: 0.98,
    girth: 1
  }
} as const
export type Setting = keyof typeof settings
export type Species = keyof typeof species
export type Look = { scene: Setting; skin: Species; motion: boolean }
export const lookKey = 'fed.grove.look.1'
export function readLook(): Look {
  const defaults: Look = { scene: 'dawn', skin: 'oak', motion: true }
  try {
    const s = JSON.parse(localStorage.getItem(lookKey) ?? '{}')
    if (Object.hasOwn(settings, s.scene) && Object.hasOwn(species, s.skin)) {
      return { scene: s.scene, skin: s.skin, motion: s.motion !== false }
    }
  } catch {
    /* file:// or private browsing may disable storage */
  }
  return defaults
}
