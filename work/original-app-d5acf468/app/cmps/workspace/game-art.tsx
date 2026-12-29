import type { ReactNode } from 'react'
import type { ChoiceMode } from '../../../choice-games'

// One small scene per game. Colours come from the card: --card-left, --card-right and a shared paper tone.
const left = 'var(--card-left)'
const right = 'var(--card-right)'
const paper = '#f3e3c6'
const night = '#17110d'
const star = (x: number, y: number, r = 9) => <path d={`M${x} ${y - r}l${r * .29} ${r * .6} ${r * .66} ${r * .09}-${r * .48} ${r * .46} ${r * .12} ${r * .66}-${r * .59}-${r * .32}-${r * .59} ${r * .32} ${r * .12}-${r * .66}-${r * .48}-${r * .46} ${r * .66}-${r * .09}z`} fill={paper} />
const heart = (x: number, y: number, size: number, fill = paper) => <path transform={`translate(${x} ${y}) scale(${size / 24})`} d='M0 10C-13 1-11-10-4-10-1-10 0-7 0-6 0-7 1-10 4-10 11-10 13 1 0 10z' fill={fill} />
const poster = (x: number, y: number, fill: string, turn = 0, extra?: ReactNode) => <g transform={`translate(${x} ${y}) rotate(${turn})`}>
  <rect x='-24' y='-36' width='48' height='72' rx='5' fill={fill} stroke={paper} strokeOpacity='.35' />{extra}</g>

const scenes: Record<ChoiceMode, ReactNode> = {
  // Two votes overlap in one match.
  vote: <><circle cx='130' cy='100' r='58' fill={left} opacity='.92' /><circle cx='190' cy='100' r='58' fill={right} opacity='.92' />
    <path d='M160 50.400a58 58 0 0 1 0 99.200a58 58 0 0 1 0-99.200z' fill={paper} />{heart(160, 100, 34, '#a1452f')}{star(72, 44)}{star(252, 152, 7)}</>,
  // One poster stays lit, the rest are crossed out.
  elimination: <>{[52, 106, 214, 268].map(x => <g key={x} opacity='.5'>{poster(x, 104, left)}<path d={`M${x - 15} 82l30 44m0-44l-30 44`} stroke={paper} strokeWidth='4' strokeLinecap='round' /></g>)}
    <path d='M160 0L108 200h104z' fill={paper} opacity='.13' />{poster(160, 100, right, 0, star(0, 0, 16))}</>,
  // Closed curtain with a question of light.
  blind: <><rect x='60' y='24' width='200' height='152' rx='6' fill={night} />
    {[0, 1, 2, 3].map(i => <g key={i}><path d={`M${62 + i * 22} 24h22q-6 80 2 152h-24q8-72 0-152z`} fill={left} opacity={1 - i * .13} /><path d={`M${258 - i * 22} 24h-22q6 80-2 152h24q-8-72 0-152z`} fill={right} opacity={1 - i * .13} /></g>)}
    <rect x='52' y='16' width='216' height='12' rx='6' fill={paper} opacity='.85' /><circle cx='160' cy='102' r='30' fill={paper} /><path d='M150 95q1-11 11-11 10 0 10 9c0 8-10 8-10 16' fill='none' stroke={night} strokeWidth='5' strokeLinecap='round' /><circle cx='161' cy='119' r='3.500' fill={night} /></>,
  // A stamp comes down on the poster.
  veto: <><g transform='translate(160 100) scale(1.42) translate(-163 -101)'>{poster(132, 104, right, -8, <path d='M-12 -10h24M-12 2h24M-12 14h14' stroke={paper} strokeOpacity='.5' strokeWidth='4' strokeLinecap='round' />)}
    <g transform='translate(196 92) rotate(14)'><rect x='-42' y='-20' width='84' height='40' rx='6' fill='none' stroke={paper} strokeWidth='5' /><path d='M-11 -9l22 18m0-18l-22 18' stroke={paper} strokeWidth='6' strokeLinecap='round' /></g></g></>,
  // Play-off bracket with a cup in the middle.
  tournament: <><g fill='none' stroke={left} strokeWidth='5' strokeLinejoin='round'><path d='M40 40h32v32h28M40 104h32V72M40 160h60v-40' /></g><g fill='none' stroke={right} strokeWidth='5' strokeLinejoin='round'><path d='M280 40h-32v32h-28M280 104h-32V72M280 160h-60v-40' /></g>
    {[40, 104, 160].map(y => <g key={y}><rect x='22' y={y - 11} width='26' height='22' rx='4' fill={left} /><rect x='272' y={y - 11} width='26' height='22' rx='4' fill={right} /></g>)}
    <path d='M134 58h52v26a26 26 0 0 1-52 0zM154 108h12v18h-12zM140 126h40v12h-40z' fill={paper} /><path d='M134 64h-14q0 26 20 28M186 64h14q0 26-20 28' fill='none' stroke={paper} strokeWidth='6' />{star(160, 82, 11)}<path d='M160 70l3.300 7 7.700 1-5.600 5.400 1.400 7.600-6.800-3.700-6.800 3.700 1.400-7.600-5.600-5.400 7.700-1z' fill={night} opacity='.55' /></>,
  // Three envelopes, one ticket slides out.
  envelopes: <>{[[82, 118, -10, left], [238, 118, 10, left]].map(([x, y, turn, fill]) => <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}><rect x='-40' y='-27' width='80' height='54' rx='5' fill={String(fill)} /><path d='M-38 -24L0 6l38-30' fill='none' stroke={paper} strokeOpacity='.6' strokeWidth='4' strokeLinejoin='round' /></g>)}
    <g transform='translate(160 104)'><path d='M-50 -12L0 -52l50 40z' fill={right} opacity='.75' /><g transform='translate(0 -28)'><rect x='-32' y='-30' width='64' height='58' rx='4' fill={paper} />{star(0, -8, 0)}<path d='M-18 -14h36M-18 -2h24' stroke={night} strokeOpacity='.55' strokeWidth='5' strokeLinecap='round' /></g><path d='M-50 -12L0 22l50-34v52a5 5 0 0 1-5 5h-90a5 5 0 0 1-5-5z' fill={right} /><path d='M-48 42L-10 12M48 42L10 12' stroke={paper} strokeOpacity='.45' strokeWidth='4' /></g></>,
  // Conditions narrow many titles down to one.
  chain: <>{[72, 116, 160, 204, 248].map((x, i) => <rect key={x} x={x - 13} y={i % 2 ? 22 : 16} width='26' height='36' rx='4' fill={i % 2 ? right : left} />)}
    <path d='M64 74h192l-30 24H94z' fill={left} opacity='.55' /><path d='M100 106h120l-26 22h-68z' fill={right} opacity='.7' />
    <path d='M160 130v12' stroke={paper} strokeWidth='4' strokeLinecap='round' /><rect x='142' y='146' width='36' height='46' rx='5' fill={paper} /><path d='M151 169l7 7 12-14' fill='none' stroke={night} strokeWidth='5' strokeLinecap='round' strokeLinejoin='round' /></>,
  // Window, moon and a lamp by the sofa.
  evening: <><rect x='54' y='22' width='122' height='100' rx='6' fill={left} /><circle cx='142' cy='54' r='19' fill={paper} /><circle cx='150' cy='48' r='16' fill={left} /><path d='M54 122V94h18V78h20v26h16V88h22v20h20V96h26v26z' fill={night} opacity='.65' /><path d='M115 22v100M54 72h122' stroke={paper} strokeWidth='4' opacity='.85' />{star(78, 46, 7)}
    <path d='M250 66l22 40h-52z' fill={right} /><path d='M246 106v64' stroke={paper} strokeWidth='4' /><path d='M220 106h52l22 70h-96z' fill={right} opacity='.22' />
    <path d='M58 140q0-14 14-14h112q14 0 14 14v36H58z' fill={right} /><path d='M46 150q0-9 9-9t9 9v18h128v-18q0-9 9-9t9 9v30H46z' fill={left} stroke={night} strokeOpacity='.35' strokeWidth='2' /></>,
  // Two shelves share one title.
  shelves: <><path d='M28 92h172M120 172h172' stroke={paper} strokeWidth='6' strokeLinecap='round' opacity='.8' />
    {[[38, 50, 42], [56, 42, 50], [76, 54, 38], [94, 46, 46], [114, 52, 40]].map(([x, y, h]) => <rect key={x} x={x} y={y} width='15' height={h - 3} rx='2' fill={left} />)}
    {[[190, 128, 44], [210, 134, 38], [230, 122, 50], [250, 132, 40], [268, 126, 46]].map(([x, y, h]) => <rect key={x} x={x} y={y} width='15' height={h - 3} rx='2' fill={right} />)}
    <g><rect x='148' y='40' width='22' height='49' rx='3' fill={paper} /><rect x='148' y='120' width='22' height='49' rx='3' fill={paper} />{heart(159, 65, 14, '#a1452f')}{heart(159, 145, 14, '#a1452f')}<path d='M159 100v12' stroke={paper} strokeWidth='4' strokeDasharray='3 5' strokeLinecap='round' /></g></>,
}

export function GameArt({ mode }: { mode: ChoiceMode }) {
  return <svg className='game-art' viewBox='0 0 320 200' preserveAspectRatio='xMidYMid meet' aria-hidden='true'>{scenes[mode]}</svg>
}
