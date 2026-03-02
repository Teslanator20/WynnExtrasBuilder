export const PREDEFINED_TAGS = ['NOTG', 'NOL', 'TCC', 'TNA', 'RAIDS', 'LOOTRUN', 'WAR', 'LEVELING'] as const

export const TAG_COLORS: Record<string, string> = {
  NOTG: '#FF8C00',
  NOL: '#AA44FF',
  TCC: '#FF4444',
  TNA: '#00CCFF',
  RAIDS: '#FFCC00',
  LOOTRUN: '#44BB44',
  WAR: '#FF5533',
  LEVELING: '#4488FF',
}

export const CLASS_ARCHETYPES: Record<string, string[]> = {
  warrior: ['Battle Monk', 'Fallen', 'Paladin'],
  archer: ['Boltslinger', 'Trapper', 'Sharpshooter'],
  mage: ['Riftwalker', 'Light Bender', 'Arcanist'],
  assassin: ['Acrobat', 'Shadestepper', 'Trickster'],
  shaman: ['Summoner', 'Ritualist', 'Acolyte'],
}

export const ARCHETYPE_COLORS: Record<string, string> = {
  Boltslinger: '#FFFF55',
  Sharpshooter: '#FF55FF',
  Trapper: '#00AA00',
  'Battle Monk': '#FFFF55',
  Fallen: '#FF5555',
  Paladin: '#55FFFF',
  Riftwalker: '#55FFFF',
  'Light Bender': '#FFFFFF',
  Arcanist: '#AA00AA',
  Shadestepper: '#AA0000',
  Trickster: '#FF55FF',
  Acrobat: '#FFFFFF',
  Summoner: '#FFFFFF',
  Acolyte: '#55FFFF',
  Ritualist: '#FF55FF',
}
