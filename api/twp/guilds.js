export const config = {
  runtime: 'edge',
};

const API_BASE = 'https://api.wynncraft.com/v3';

const GUILD_PREFIXES = [
  'Zamn', 'SEQ', 'Aeq', 'HSP', 'ETKW', 'ANO',
  'AVO', 'ESI', 'Nia', 'Ico', 'Eden',
  'SOVR', 'PUN', 'BFS', 'TAq', 'PROF',
  'Frmr', 'Maya',
];

const STAFF_NAMES = [
  'Salted', 'Grian', 'Jumla', 'clx_', 'Crunkle', 'HeyZeer0',
  'Nepmia', 'MowerOfSocks', 'Terminated', 'Michael', 'Imaxe', 'Irony',
  'lexnt', 'Tealycraft', 'Lumia', 'Hams', 'birb', 'LegendMC119',
  'RandomDuckNerd', 'KeytarAshes', 'Ph8enix', 'Deusphage', 'keplyr',
  'daeja_vu', 'Texilated', 'Snerp', 'AfroSnail', 'FireHeart27',
  'LuxioCat', 'KingEggplant', 'Plasmatic', 'Dragunovi', 'LadyNebula',
  'EmeraldsEmerald', '_qe', 'Magicmakerman', 'Daisukekage',
  'Star__Bright', 'That1Strange1Guy', '9o62', 'LuCoolUs', 'SirRoboB0b',
  'AJlovesgaming19', 'LeoCTW', 'xSuper_Jx', 'Mardeknius', 'nicktree',
  'olinus10', 'AngieTape', 'Greyborne', 'wisedrag', 'touhoku',
  'DrBracewell', 'altamoth', 'HarryOtterTM', 'Wetherspoon', 'Zetrokzebro',
  'Peakerchu', 'GamerHD0106', 'Samsam101', 'zenythia', 'SugVon',
  'RealUnicornKitty', 'fishcute', 'TarotVTuber', 'Monkeyhue', 'kyrkis',
  'Hypochloride', 'HalfCat', 'Rythew', 'Toy', 'Chigo',
  'NagisaStreams', 'EchoingWinds', 'Jbip', 'Emil', 'PeterMarius',
  'Pianoplayer1', 'andreasmachtdas', 'Monkeykapaa', 'block36_', 'Winteria',
  'JerryStuffRo', 'ElectricCurrent', 'Selvut283', 'Morange', 'Autosmord',
  'btdmaster', 'Lemon', 'astralproject', 'Cal_and_Ben', 'linnyflower',
  'FriesBeforeGuyz', 'ImNotYourAEB', 'Vaky', 'CattenXP', 'Unbeatable',
  'Ezoey_c', 'Fiqshy', 'asinasura', 'Steamed_Kalamari', 'punscake',
  'Enderclaw', 'cal_and_ben', '_juliqn', 'AmbassadorDazz', 'BoltyBlud',
  'Dream', 'Fiery_Mystery', 'Fowlgorithm', 'Hansby', 'ItzAzura',
  'JohnBleu', 'JokeOfJoke', 'Julinho', 'LesbianDream', 'Lunatic_Lady',
  'QwertyKat14', 'RafaelGomes', 'Rexshell', 'SixL__', 'Soulbound',
  'Volkzz101', 'yuliqn', 'Naraka00', 'MilkeeW', 'Jekie',
  'caelxsti', '1n_L',
];

export default async function handler(_request) {
  const allNames = [];
  const guildsInfo = [];

  for (const prefix of GUILD_PREFIXES) {
    try {
      const resp = await fetch(`${API_BASE}/guild/prefix/${encodeURIComponent(prefix)}`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      const name = data?.name ?? prefix;
      const pfx = data?.prefix ?? prefix;
      const memberData = data?.members ?? {};
      let count = 0;
      for (const rank of ['owner', 'chief', 'strategist', 'captain', 'recruiter', 'recruit']) {
        const rankMembers = memberData[rank];
        if (rankMembers && typeof rankMembers === 'object') {
          for (const mname of Object.keys(rankMembers)) {
            allNames.push(mname);
            count++;
          }
        }
      }
      guildsInfo.push({ prefix: pfx, name, members: count });
    } catch {
      // skip failed guild
    }
  }

  const nameSet = new Set(allNames);
  for (const s of STAFF_NAMES) {
    if (!nameSet.has(s)) allNames.push(s);
  }

  return new Response(
    JSON.stringify({ names: allNames, guilds: guildsInfo, total: allNames.length }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    }
  );
}
