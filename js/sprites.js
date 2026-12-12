/**
 * レトロRPG風 ドット絵スプライト (SVG Pixel Art)
 */

function renderPixelGrid(grid, palette, size = 12) {
  let rects = '';
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${palette[ch]}" />`;
    }
  }
  return `<svg viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg">${rects}</svg>`;
}

const SPRITES = {
  slime: {
    palette: { B: '#339af0', L: '#74c0fc', D: '#1864ab', W: '#ffffff', K: '#0b0c10' },
    grid: [
      '.....BB.....',
      '....BLLB....',
      '...BLLLLB...',
      '..BLLLLLLB..',
      '..BLKWKWLB..',
      '.BLLKWKWLLB.',
      '.BLLLLLLLLB.',
      '.BDDDDDDDDB.',
      '..DDDDDDDD..',
      '............',
      '............',
      '............',
    ],
  },
  bat: {
    palette: { P: '#845ef7', D: '#5f3dc4', R: '#ff6b6b', W: '#ffffff', K: '#111' },
    grid: [
      '............',
      '.P........P.',
      'PPP..PP..PPP',
      'PPDPPPPPPDpp'.replace('pp', 'PP'),
      '.PPPPPPPPPP.',
      '..PPKPPKPP..',
      '..PPRPPPRP..',
      '...PPPPPP...',
      '....P..P....',
      '............',
      '............',
      '............',
    ],
  },
  goblin: {
    palette: { G: '#51cf66', D: '#2b8a3e', R: '#ff8787', B: '#8d6e63', Y: '#ffd43b', K: '#111' },
    grid: [
      '....GGGG....',
      '..GGGGGGGG..',
      '.GGGKGGKGGG.',
      '..GGYGGYGG..',
      '...GGRRGG...',
      '..BBBBBBBB..',
      '.BBYYYYYYBB.',
      '.BBBBBBBBBB.',
      '..DD....DD..',
      '..DD....DD..',
      '............',
      '............',
    ],
  },
  golem: {
    palette: { S: '#868e96', D: '#495057', L: '#ced4da', Y: '#fcc419', R: '#ff6b6b' },
    grid: [
      '...SSSSSS...',
      '..SLLLLLLS..',
      '..SSK..KSS..',
      '..SSRYYRSS..',
      '.SSSSSSSSSS.',
      'SSDDDDDDDDSS',
      'SS.DDDDDD.SS',
      'SS.DDDDDD.SS',
      '...DD..DD...',
      '..DDD..DDD..',
      '............',
      '............',
    ],
  },
  boss: {
    palette: { P: '#ae3ec9', D: '#5f3dc4', R: '#ff6b6b', Y: '#ffd43b', W: '#ffffff', K: '#0b0c10' },
    grid: [
      '.Y........Y.',
      '.YY..YY..YY.',
      '..PPPPPPPP..',
      '.PPPPPPPPPP.',
      '.PPKPPPPKPP.',
      '.PPRPPPPRPP.',
      '..PPPPPPPP..',
      'DDDDYYYYDDDD',
      'DDPPPPPPPPDD',
      '.DPPPPPPPPD.',
      '..DD....DD..',
      '.DDD....DDD.',
    ],
  },
};

export function getEnemySpriteSVG(spriteKey) {
  const data = SPRITES[spriteKey] || SPRITES.slime;
  return renderPixelGrid(data.grid, data.palette, 12);
}
