'use strict'
function art(i,l,f='',uid='a'){
const col='#'+colors[i],g=uid+i,part=[
'M-57 -32L-68 -94L-26 -52 M-45 14L-103 -15L-92 40L-60 33',
'M-43 -28Q-103 -48 -77 -94Q-74 -57 -33 -64',
'M-62 -12L-78 -90Q-38 -83 -14 -46 M-26 49Q-122 59 -95 -19Q-90 22 -45 10',
'M-54 20Q-91 119 -28 68L-14 28 M-28 39Q-36 115 0 78L0 40',
'M0 -76Q-45 -101 -55 -58Q-109 -55 -78 -5Q-110 44 -52 49Q-47 93 0 76',
'M-36 -37L-51 -104L-57 -87L-82 -99L-70 -75L-48 -41 M-43 -16Q-104 -65 -93 -21Q-78 4 -48 1',
'M-20 0Q-132 -139 -104 -19L-74 10Q-112 85 -29 51',
'M-44 24Q-114 58 -106 -32L-87 -11L-74 -42Q-53 -28 -63 8',
'M-37 12Q-56 -38 -112 -58Q-109 -18 -81 -9L-111 -20Q-96 37 -48 36 M-46 -28L-49 -80L-14 -40',
'M-21 -38Q-54 -126 -92 -50Q-105 -10 -75 -16Q-86 -64 -53 -51L-50 -22',
'M-39 10L-109 -20L-91 18L-104 36L-40 32 M0 -42Q-6 -100 -42 -81Q-13 -114 0 -63',
'M-45 -9Q-123 -75 -92 2Q-120 76 -35 26 M0 -36Q-35 -91 0 -79'][i]
const pair=s=>s+'<g transform="scale(-1 1)">'+s+'</g>'
const coat='url(#'+g+')'
const tails=[
'M-28 42Q-85 96 -97 11Q-72 48 -37 22',
'M-30 36Q-79 53 -83 5L-99 -14Q-116 22 -93 13Q-88 70 -30 55',
'M-20 47Q-101 105 -106 17Q-108 -2 -121 -11Q-79 -8 -48 29',
'M-5 44Q-60 106 -78 48Q-55 65 -47 14',
'M-22 54Q-97 87 -91 33L-107 19L-86 4L-79 25Q-90 57 -34 29',
'M-20 40Q-82 95 -81 14Q-61 42 -25 14',
'M-30 37Q-92 93 -97 42L-78 9L-36 14',
'M-30 52Q-108 90 -111 14L-123 -9L-99 -30L-92 7Q-101 43 -39 24',
'M-23 36Q-76 95 -117 50Q-79 57 -81 14L-44 5',
'M-5 30Q-44 103 -87 65L-66 19',
'M-27 47Q-105 90 -94 7L-117 -18L-94 -13L-80 -30L-82 9Q-85 43 -51 23',
'M-20 40Q-85 93 -122 30Q-104 36 -100 -7Q-66 21 -57 12'
]
// Paired markings on each species' silhouette.
const detail=[
 'M-56 -49L-60 -72L-38 -55 M-71 1L-91 -6L-80 16',
 'M-55 -43Q-85 -61 -77 -83L-68 -61',
 'M-67 -34L-72 -77L-33 -46Z M-110 7Q-98 24 -83 24L-100 32Z',
 'M-60 40Q-68 77 -56 77Q-63 60 -49 39',
 'M-67 -33L-86 -43L-74 -17L-90 -7L-66 1',
 'M-61 -12Q-87 -39 -84 -16Q-77 -3 -61 -12',
 'M-62 -19Q-107 -93 -92 -19L-71 3 M-70 19Q-113 63 -62 40',
 'M-73 12L-95 -12L-89 14L-69 23',
 'M-63 2Q-91 -15 -98 -42L-56 -11 M-73 19L-98 -8L-61 10',
 'M-65 -39Q-82 -65 -82 -26L-88 -48L-70 -61',
 'M-56 7L-96 -10L-79 15L-93 28L-61 22',
 'M-67 -12Q-102 -55 -87 0L-60 12 M-62 17L-82 38L-65 34'
][i]
const ears=pair('<g class="ears"><path d="'+part+'" fill="'+coat+'"/>'+'<path d="'+detail+'" fill="'+(i%3===2?'#d19ee9':'#fff5cc')+'" opacity=".82" stroke="none"/>'+'</g>')
const eye=f==='sleep'||f==='happy'
 ? '<path d="M-38 6q11 '+(f==='sleep'?12:-15)+' 22 0" fill="none" stroke="#231b45" stroke-width="4" stroke-linecap="round"/>'
 : '<ellipse cx="-27" cy="4" rx="11" ry="14" fill="#181c44"/><ellipse cx="-27" cy="10" rx="7" ry="5" fill="#675ca3"/><circle cx="-30" cy="0" r="4" fill="white"/><circle cx="-23" cy="8" r="2" fill="white"/><path d="M-35 -7l-5 -3" stroke="#181c44" stroke-width="2.5" stroke-linecap="round"/>'
const sigil='<text text-anchor="middle" y="'+(l?-21:7)+'" font-size="'+(l?22:44)+'" fill="#323054">'+signs[i][2]+'︎</text>'
return `<svg viewBox="-134 -134 268 268" aria-hidden="true">
<defs><radialGradient id="${g}" cx=".38" cy=".18" r=".88">
<stop stop-color="white"/><stop offset=".52" stop-color="${col}"/><stop offset=".93" stop-color="#524984"/><stop offset="1" stop-color="${col}"/></radialGradient></defs>
<g class="${f==='happy'?'cheer':''}" fill="${coat}" stroke="#fff" stroke-linejoin="round" stroke-width="1.35">
${!l?`<path d="M0 -85C-51 -85 -109 76 0 76S51 -85 0 -85Z"/>
<ellipse cy="-4" rx="34" ry="37" fill="#ffffff4d"/>
<path d="M-55 30L-30 48L0 34L30 48L55 30" fill="none" stroke-width="5"/>
<path d="M-39 -41Q-26 -65 -8 -69" fill="none" stroke-width="7" stroke-linecap="round"/>
<path d="M-51 -25Q-36 -53 -7 -49" fill="none" stroke="#fff8" stroke-width="5" stroke-linecap="round"/>
<g stroke="none">${sigil}</g>`:`
${l>1?pair('<path d="M-20 45Q-115 92 -119 -61Q-88 -24 -46 -9Z" opacity=".72"/>'):''}
<path class="tail" d="${tails[i]}"/>
${i===2?'<path class="tail" transform="scale(-1 1)" d="'+tails[i]+'"/>':''}
<ellipse cy="44" rx="48" ry="42"/><ellipse cy="55" rx="31" ry="27" fill="#fff8e5"/>
${pair('<ellipse cx="-29" cy="77" rx="18" ry="12"/><ellipse cx="-45" cy="49" rx="12" ry="17" transform="rotate(25 -45 49)"/>')}
${ears}
${pair('<path d="M-24 41Q-48 47 -39 70Q-26 73 -23 51" fill="'+coat+'"/>')}
<path d="M-33 39Q0 69 33 39L30 52Q0 74 -30 52Z" fill="#255074"/>
<path d="M0 48L7 57L0 66L-7 57Z" fill="#ffde83"/>
<path d="M0 -59 C-55 -59 -67 -21 -68 8 Q-70 52 0 50 Q70 52 68 8 C67 -21 55 -59 0 -59Z"/>
<path d="M-60 18Q-54 -8 -23 0Q0 11 23 0Q54 -8 60 18Q55 44 0 45Q-55 44 -60 18" fill="#fff9" stroke="none"/>
<g stroke="none">${sigil}
<g class="gaze">
<g class="eyes">${pair(eye)}</g>
${pair('<path d="M-54 11l6 2m-4 6l5 1" stroke="#fff" stroke-width="2"/><ellipse cx="-43" cy="20" rx="10" ry="5" fill="#ff8da8" opacity=".65"/>')}
<path d="M-10 19Q-5 26 0 19Q5 26 10 19" fill="none" stroke="#292341" stroke-linecap="round" stroke-width="2.6"/>
<path d="M-4 14H4L0 18Z" fill="#302544"/>
</g></g>
${l>1?'<path d="M-13 50L0 45L13 50L0 69Z" fill="#ffc25b"/>':''}
${l>2?crest(db.pets[i]):""}
<text x="65" y="-70" stroke="none" fill="#fff6b7" font-size="26">${f==='sleep'?'Zz':f==='happy'?'♥':f==='trip'?'✦':''}</text>`}
</g></svg>`
}

const decorations=[
 '<path d="M35 70V32M35 56Q5 55 8 39Q28 36 35 56M35 62Q47 41 67 48Q66 63 35 62" fill="#88ebca" stroke="#88ebca" stroke-width="3"/>'+[0,72,144,216,288].map(a=>'<ellipse cx="35" cy="14" rx="10" ry="15" fill="#ffe1f6" transform="rotate('+a+' 35 28)"/>').join('')+'<circle cx="35" cy="28" r="10" fill="#ffd474"/>',
 '<path d="M5 43L18 30L25 41L36 3L54 23L48 45L64 33L61 61L32 71L11 61Z" fill="#8defff"/><path d="M36 3L32 71L54 23M5 43L32 71L25 41M64 33L48 45L32 71" fill="#6975ec"/>',
 '<path d="M6 70Q15 43 16 31L24 38L21 24Q35 6 66 1Q65 27 50 39L33 41L43 46L11 60Z" fill="#e6d6ff"/><path d="M5 71L57 12" stroke="#ffacdf" stroke-width="4"/>'
]
function ornament(i){
 return decorations[i]?'<svg viewBox="0 0 74 74">'+decorations[i]+'</svg>':''
}
