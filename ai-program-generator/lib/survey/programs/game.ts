import { GENERATION_NAME_INPUT_ENABLED } from '@/lib/ai/generationPrivacy';
import type { ProgramType } from '../types';

const LEGACY_ACTION_GENRES = new Set(['dodge', 'collect', 'mole', 'run']);
const HERO_GENRES = new Set(['dodge', 'collect', 'run', 'shooter']);
const MOVEMENT_GENRES = new Set(['dodge', 'collect', 'run']);

export const game: ProgramType = {
  id: 'game',
  label: '게임',
  icon: '🎮',
  basePrompt:
    '실제로 플레이되는 완성형 캐주얼 게임 웹 프로그램을 만들어줘. ' +
    '시작 버튼을 누르면 바로 게임을 할 수 있게 해. 고른 장르에 맞게 점수·진행을 보여주고, 승리·종료 조건이 있을 때는 결과와 다시하기를 보여줘. ' +
    '모든 게임 로직은 완전히 작동하게 만들어.',
  buildName: (a) => {
    if (a.genre === 'dodge') return '피하기 게임';
    if (a.genre === 'collect') return '모으기 게임';
    if (a.genre === 'mole') return '두더지 잡기';
    if (a.genre === 'run') return '달리기 게임';
    if (a.genre === 'rps') return '가위바위보';
    if (a.genre === 'memory') return '짝 맞추기 게임';
    if (a.genre === 'blockstack') return '블록 쌓기 게임';
    if (a.genre === 'breakout') return '블록 깨기 게임';
    if (a.genre === 'snake') return '꼬리 키우기 게임';
    if (a.genre === 'shooter') return '우주 슈팅 게임';
    if (a.genre === 'tower') return '탑 높이 쌓기 게임';
    if (a.genre === 'numbermerge') return '숫자 합치기 게임';
    return '나의 게임';
  },
  steps: [
    // STEP 1 — 장르
    {
      id: 'genre',
      role: 'type',
      question: '어떤 종류의 게임을 만들까?',
      options: [
        {
          id: 'dodge',
          label: '피하기',
          icon: '💨',
          promptFragment: '위에서 장애물이 떨어지고 주인공을 좌우로 움직여 피하는 게임.',
        },
        {
          id: 'collect',
          label: '모으기',
          icon: '⭐',
          promptFragment: '위에서 아이템이 떨어지고 주인공을 움직여 아이템을 모으는 게임.',
        },
        {
          id: 'mole',
          label: '두더지 잡기',
          icon: '🐹',
          promptFragment: '격자 구멍에서 두더지가 랜덤하게 나타나면 클릭해서 잡는 게임.',
        },
        {
          id: 'run',
          label: '달리기',
          icon: '🏃',
          promptFragment: '주인공이 자동으로 달리고 장애물을 점프해서 피하는 무한 달리기 게임.',
        },
        {
          id: 'rps',
          label: '가위바위보',
          icon: '✊',
          promptFragment:
            '컴퓨터와 가위바위보 대결을 하는 게임. 가위·바위·보 버튼 3개를 누르면 컴퓨터도 무작위로 내고, 승/패/비김을 판정해 보여줘. 승패 기록(내 승리·컴퓨터 승리·비김 횟수)을 화면에 표시해.',
        },
        {
          id: 'memory',
          label: '짝 맞추기',
          icon: '🃏',
          promptFragment:
            '뒤집힌 카드에서 같은 그림 두 장을 찾는 기억력 짝 맞추기 게임. 카드를 두 장 뒤집어 그림이 같으면 열린 채로 두고, 다르면 잠시 보여준 뒤 다시 뒤집어. 모든 짝을 찾으면 축하 화면을 보여줘.',
        },
        {
          id: 'blockstack',
          label: '블록 쌓기',
          icon: '🧱',
          promptFragment:
            '10×18 고정 격자에서 여러 모양의 블록이 한 칸씩 내려오는 블록 쌓기 게임. 블록은 좌우 이동과 회전을 할 수 있고, 이동하거나 회전하기 전에 벽·바닥·쌓인 블록과 겹치는지 검사해. 더 내려갈 수 없으면 블록을 격자에 고정하고, 가득 찬 줄은 아래쪽부터 지운 뒤 위의 줄을 내려. 새 블록의 생성 위치가 이미 막혀 있으면 게임 오버로 처리해. 다음 블록을 보여주고, 키보드 방향키와 화면의 큰 조작 버튼을 모두 제공해.',
        },
        {
          id: 'breakout',
          label: '블록 깨기',
          icon: '🏓',
          promptFragment:
            '화면 아래의 막대를 움직여 공을 튕기고 위쪽 블록을 깨는 게임. 공은 벽·막대·블록과 닿은 면에 맞게 튕기고, 같은 충돌을 여러 번 계산해 공이 붙지 않게 해. 공을 놓치면 목숨 3개 중 하나가 줄고 공과 막대를 안전한 시작 위치로 되돌려. 블록을 모두 깨면 성공 화면을, 목숨이 0이면 게임 오버 화면을 보여줘. 방향키·마우스 드래그·터치 드래그로 막대를 움직일 수 있게 해.',
        },
        {
          id: 'snake',
          label: '꼬리 키우기',
          icon: '🐍',
          promptFragment:
            '고정 격자에서 일정한 시간 간격마다 한 칸씩 움직이는 꼬리 키우기 게임. 먹이는 뱀이 차지하지 않은 빈 칸에만 만들고, 먹으면 꼬리가 한 칸 길어지며 점수가 올라가. 진행 방향의 바로 반대 방향으로는 즉시 꺾을 수 없게 하고, 벽이나 자기 몸에 닿으면 게임 오버로 처리해. 방향키와 화면의 큰 방향 버튼을 모두 제공해.',
        },
        {
          id: 'shooter',
          label: '우주 슈팅',
          icon: '👾',
          promptFragment:
            '화면 아래의 주인공을 좌우로 움직이며 위쪽 적을 향해 발사하는 우주 슈팅 게임. 적·탄환·충돌 판정을 각각 관리하고, 화면 밖으로 나가거나 맞은 대상은 반복 처리되지 않게 안전하게 제거해. 적을 맞히면 점수가 오르고, 적과 부딪히거나 적이 바닥에 닿으면 목숨이 줄며, 목숨이 0이면 게임 오버로 처리해. 방향키와 화면 이동 버튼으로 움직이고, 스페이스바와 화면의 큰 발사 버튼으로 발사할 수 있게 해.',
        },
        {
          id: 'tower',
          label: '탑 높이 쌓기',
          icon: '🏗️',
          promptFragment:
            '블록이 좌우로 움직일 때 알맞은 순간에 떨어뜨려 탑을 높이 쌓는 게임. 클릭·터치·스페이스바로 블록을 떨어뜨리고, 아래 블록과 겹친 부분만 다음 층의 발판으로 남겨. 겹치지 않은 부분은 잘라 떨어뜨리고, 전혀 겹치지 않으면 게임 오버로 처리해. 쌓은 층수를 점수로 크게 보여주고 탑이 높아져도 화면 안에서 현재 층을 볼 수 있게 카메라를 올려.',
        },
        {
          id: 'numbermerge',
          label: '숫자 합치기',
          icon: '🔢',
          promptFragment:
            '4×4 격자에서 같은 숫자 타일을 합치는 게임. 처음에는 빈 칸 두 곳에 타일을 만들고, 한 방향으로 움직일 때 타일을 압축하고 같은 숫자를 합친 뒤 다시 압축해. 한 번 움직이는 동안 각 타일은 한 번만 합쳐지게 해. 실제로 격자가 움직였을 때만 빈 칸에 새 타일을 하나 만들고, 목표 숫자를 만들면 성공 화면을 보여줘. 빈 칸이 없고 상하좌우로 합칠 수도 없을 때만 게임 오버로 처리해. 방향키·스와이프·화면 방향 버튼을 모두 제공해.',
        },
      ],
    },
    // STEP 2 — 모을 것 (genre=collect일 때만) [Chain Level 1]
    {
      id: 'collectitem',
      role: 'goal',
      question: '무엇을 모을까?',
      showIf: (a) => a.genre === 'collect',
      options: [
        {
          id: 'star',
          label: '별',
          icon: '⭐',
          promptFragment: '하늘에서 떨어지는 별을 모아.',
        },
        {
          id: 'fruit',
          label: '과일',
          icon: '🍎',
          promptFragment: '나무에서 떨어지는 과일을 바구니에 담아.',
        },
        {
          id: 'coin',
          label: '금화',
          icon: '🪙',
          promptFragment: '반짝이는 금화를 모아.',
        },
        {
          id: 'candy',
          label: '사탕',
          icon: '🍬',
          promptFragment: '달콤한 사탕을 모아.',
        },
      ],
    },
    // STEP 3 — 별 효과 (collectitem=star일 때만) [Chain Level 2]
    {
      id: 'star_effect',
      role: 'appearance',
      question: '별을 잡을 때 어떤 효과가 날까?',
      showIf: (a) => a.genre === 'collect' && a.collectitem === 'star',
      options: [
        {
          id: 'sparkle',
          label: '반짝반짝',
          icon: '✨',
          promptFragment: '별을 잡을 때 주변에 반짝이 파티클이 퍼지는 효과를 넣어.',
        },
        {
          id: 'explode',
          label: '팡! 터지기',
          icon: '💥',
          promptFragment: '별을 잡을 때 별이 작은 폭발처럼 퍼지며 사라지는 효과를 넣어.',
        },
        {
          id: 'trail',
          label: '빛 꼬리',
          icon: '🌠',
          promptFragment: '별을 잡기 전까지 빛나는 꼬리가 남으며 떨어지는 효과를 넣어.',
        },
      ],
    },
    // STEP 4 — 주인공 (캐릭터를 직접 움직이는 장르만)
    {
      id: 'hero',
      role: 'appearance',
      showIf: (a) => HERO_GENRES.has(String(a.genre)),
      question: '주인공 모습은?',
      options: [
        {
          id: 'cat',
          label: '고양이',
          icon: '🐱',
          promptFragment: '주인공은 귀여운 고양이 캐릭터야.',
        },
        {
          id: 'rocket',
          label: '로켓',
          icon: '🚀',
          promptFragment: '주인공은 작은 로켓이야.',
        },
        {
          id: 'frog',
          label: '개구리',
          icon: '🐸',
          promptFragment: '주인공은 귀여운 초록 개구리야.',
        },
        {
          id: 'penguin',
          label: '펭귄',
          icon: '🐧',
          promptFragment: '주인공은 뒤뚱뒤뚱 귀여운 펭귄이야.',
        },
        {
          id: 'robot',
          label: '로봇',
          icon: '🤖',
          promptFragment: '주인공은 작은 로봇이야.',
        },
        {
          id: 'photo',
          label: '내 사진으로',
          icon: '📷',
          needsPhoto: true,
          promptFragment: '주인공은 내가 올린 사진이야. 첨부한 사진을 주인공 캐릭터로 사용해(둥글게 잘라 얼굴처럼 보여도 좋아).',
        },
      ],
    },
    // STEP 5 — 조작 (기존 이동형 장르만 — 새 장르는 장르 규칙에 맞는 조작을 고정 제공)
    {
      id: 'control',
      role: 'control',
      showIf: (a) => MOVEMENT_GENRES.has(String(a.genre)),
      question: '어떻게 조작할까?',
      options: [
        {
          id: 'click',
          label: '마우스·터치',
          icon: '👆',
          promptFragment: '마우스를 클릭하거나 화면을 터치한 방향으로 주인공을 이동(또는 점프)시켜.',
        },
        {
          id: 'arrow',
          label: '방향키',
          icon: '⌨️',
          promptFragment: '키보드 방향키로 주인공을 이동(또는 점프)시켜.',
        },
        {
          id: 'both',
          label: '둘 다',
          icon: '🕹️',
          promptFragment: '방향키와 마우스 클릭·터치 모두 사용해 주인공을 이동(또는 점프)시켜.',
        },
        {
          id: 'tilt',
          label: '화면 기울이기',
          icon: '📱',
          promptFragment: '기기를 기울여 움직이되, 기울이기가 안 되는 기기에서는 방향키·화면 버튼으로도 움직일 수 있게 해.',
        },
      ],
    },
    // STEP 6 — 배경
    {
      id: 'background',
      role: 'decor',
      question: '게임 배경은?',
      options: [
        {
          id: 'sky',
          label: '하늘',
          icon: '☁️',
          promptFragment: '배경은 밝고 파란 하늘이야.',
        },
        {
          id: 'space',
          label: '우주',
          icon: '🌌',
          promptFragment: '배경은 별이 가득한 어두운 우주야.',
        },
        {
          id: 'sea',
          label: '바닷속',
          icon: '🌊',
          promptFragment: '배경은 파랗고 맑은 바닷속이야.',
        },
        {
          id: 'forest',
          label: '숲',
          icon: '🌲',
          promptFragment: '배경은 초록 나무가 있는 숲이야.',
        },
        {
          id: 'city',
          label: '도시',
          icon: '🏙️',
          promptFragment: '배경은 빌딩이 늘어선 밤 도시야.',
        },
      ],
    },
    // STEP 7 — 점수 규칙 (기존 액션 장르만 — 나머지는 장르별 점수 규칙 사용)
    {
      id: 'scoring',
      role: 'rule',
      showIf: (a) => LEGACY_ACTION_GENRES.has(String(a.genre)),
      question: '점수 규칙은?',
      options: [
        {
          id: 'time',
          label: '오래 버티면 점수',
          icon: '⏱️',
          promptFragment: '살아남은 시간이 길수록 점수가 올라가.',
        },
        {
          id: 'count',
          label: '한 번 성공할 때마다 점수',
          icon: '🎯',
          promptFragment: '아이템을 모으거나 두더지를 잡거나 장애물을 피하는 등 이 장르의 기본 동작에 성공할 때마다 점수가 올라가.',
        },
        {
          id: 'combo',
          label: '연속으로 성공하면 보너스',
          icon: '🔥',
          promptFragment: '선택 장르의 기본 동작에 연속으로 성공할수록 콤보가 쌓이고 점수가 두 배·세 배로 올라가.',
        },
        {
          id: 'distance',
          label: '새 구간마다 보너스',
          icon: '📏',
          promptFragment: '달리기에서는 일정 거리를 지날 때, 다른 장르에서는 진행 단계가 하나 끝날 때 구간 보너스를 줘.',
        },
      ],
    },
    // STEP 7-b — 언제 끝날까(승리·종료 조건). 점수 규칙은 '어떻게 점수가 오르나'만 정하고
    // '언제 끝나나'가 없어 무한 플레이가 되던 공백을 메운다. '조건' 개념의 가장 또렷한 사례.
    // rps·memory는 자체 종료(판 수/짝 완성)가 있어 제외.
    {
      id: 'endcond',
      role: 'rule',
      showIf: (a) => LEGACY_ACTION_GENRES.has(String(a.genre)),
      question: '게임은 언제 끝날까?',
      options: [
        {
          id: 'time',
          label: '30초 동안 버티기',
          icon: '⏱️',
          promptFragment:
            '30초 제한 시간을 두고, 남은 시간을 화면에 크게 보여줘. 시간이 0이 되면 게임을 끝내고 최종 점수를 보여줘.',
        },
        {
          id: 'target',
          label: '목표 점수 채우기',
          icon: '🎯',
          promptFragment:
            '목표 점수(예: 30점)를 정해 화면에 보여주고, 그 점수에 먼저 도달하면 "성공!"을 보여주며 게임을 끝내.',
        },
        {
          id: 'life',
          label: '목숨 3개 다 쓰면 끝',
          icon: '❤️',
          promptFragment:
            '목숨을 3개 주고 화면에 하트로 보여줘. 부딪히거나 놓치면 목숨이 하나 줄고, 0이 되면 게임을 끝내.',
        },
        {
          id: 'endless',
          label: '끝없이 계속',
          icon: '♾️',
          promptFragment: '따로 끝나는 조건 없이 계속 즐길 수 있게 하고, 최고 점수만 기록해.',
        },
      ],
    },
    // STEP 8 — 속도 (액션 장르만 — rps/memory는 속도 개념 없음)
    {
      id: 'speed',
      role: 'flow',
      showIf: (a) => LEGACY_ACTION_GENRES.has(String(a.genre)),
      question: '게임 속도는?',
      options: [
        {
          id: 'fixed',
          label: '처음부터 끝까지 같아요',
          icon: '🚗',
          promptFragment: '게임 속도는 처음부터 끝까지 일정하게 유지해.',
        },
        {
          id: 'fast',
          label: '점점 빨라져요',
          icon: '🚀',
          promptFragment: '진행할수록 달리기가 빨라지거나 두더지가 더 짧게 나오거나 떨어지는 대상이 빨라지도록, 선택 장르에 맞게 속도를 점점 높여.',
        },
      ],
    },
    // STEP 9 — 빨라지는 정도 (speed=fast일 때만) [Conditional]
    {
      id: 'speedup',
      role: 'flow',
      question: '얼마나 빨라질까?',
      showIf: (a) => LEGACY_ACTION_GENRES.has(String(a.genre)) && a.speed === 'fast',
      options: [
        {
          id: 'gentle',
          label: '살살 빨라져요',
          icon: '🐌',
          promptFragment: '속도가 아주 조금씩 서서히 빨라지게 해.',
        },
        {
          id: 'moderate',
          label: '적당히 빨라져요',
          icon: '🐇',
          promptFragment: '속도가 적당히 빨라지게 해.',
        },
        {
          id: 'sudden',
          label: '갑자기 확 빨라져요',
          icon: '⚡',
          promptFragment: '특정 점수마다 속도가 확 빠르게 껑충 올라가게 해.',
        },
      ],
    },
    // STEP 10 — 파워업 (액션 장르만, multi)
    {
      id: 'powerup',
      role: 'rule',
      showIf: (a) => LEGACY_ACTION_GENRES.has(String(a.genre)),
      question: '파워업 아이템도 넣을까? (여러 개 골라도 돼)',
      multi: true,
      options: [
        {
          id: 'shield',
          label: '방패',
          icon: '🛡️',
          promptFragment: '방패 아이템을 잡으면 3초 동안 무적이 돼.',
        },
        {
          id: 'magnet',
          label: '자석',
          icon: '🧲',
          promptFragment: '자석 아이템을 잡으면 5초 동안 주변 아이템이 저절로 빨려 들어와.',
        },
        {
          id: 'slow',
          label: '느리게 버튼',
          icon: '🐢',
          promptFragment: '느리게 아이템을 잡으면 5초 동안 모든 것이 슬로모션으로 느려져.',
        },
        {
          id: 'none',
          label: '없어도 돼',
          icon: '🚫',
          promptFragment: '보호막·시간 느려짐·점수 두 배·놀람 상자 같은 파워업을 넣지 마.',
          exclusive: true,
        },
      ],
    },
    // STEP 11 — 파워업 효과 강도 (powerup에 none이 없을 때) [Conditional]
    {
      id: 'powerup_effect',
      role: 'output',
      question: '파워업을 잡을 때 어떤 효과를 줄까?',
      showIf: (a) => {
        if (!LEGACY_ACTION_GENRES.has(String(a.genre))) return false;
        const p = a.powerup;
        if (Array.isArray(p)) return p.length > 0 && !p.includes('none');
        return false;
      },
      options: [
        {
          id: 'flash',
          label: '화면 번쩍',
          icon: '💥',
          promptFragment: '파워업을 잡으면 화면이 잠깐 밝게 번쩍이며 효과가 발동해.',
        },
        {
          id: 'sound',
          label: '신나는 소리',
          icon: '🎵',
          promptFragment: '파워업을 잡으면 신나는 효과음이 울리며 발동해.',
        },
        {
          id: 'both',
          label: '번쩍 + 소리',
          icon: '✨',
          promptFragment: '파워업을 잡으면 화면이 번쩍이고 효과음도 함께 울려.',
        },
      ],
    },
    // STEP 12 — 두더지 종류 (genre=mole일 때만) [Conditional]
    {
      id: 'mole_type',
      role: 'goal',
      question: '어떤 두더지가 나올까?',
      showIf: (a) => a.genre === 'mole',
      options: [
        {
          id: 'ghost',
          label: '귀신 두더지',
          icon: '👻',
          promptFragment: '가끔 귀신 두더지가 나타나는데, 잡으면 점수가 2배로 올라가.',
        },
        {
          id: 'gold',
          label: '황금 두더지',
          icon: '🥇',
          promptFragment: '황금 두더지가 나타나면 잡을 때 보너스 점수를 줘.',
        },
        {
          id: 'baby',
          label: '아기 두더지',
          icon: '🐹',
          promptFragment: '아기 두더지는 작고 빠르게 움직여. 잡으면 더 높은 점수를 줘.',
        },
        {
          id: 'fast',
          label: '빠른 두더지',
          icon: '⚡',
          promptFragment: '빠른 두더지가 가끔 등장해서 순식간에 사라져.',
        },
      ],
    },
    // STEP 13 — 피할 것 / 넘을 것 (genre=dodge||run일 때만) [Conditional]
    {
      id: 'obstacle_type',
      role: 'goal',
      question: '무엇을 피할까?',
      showIf: (a) => a.genre === 'dodge' || a.genre === 'run',
      options: [
        {
          id: 'meteor',
          label: '운석',
          icon: '☄️',
          promptFragment: '장애물은 하늘에서 떨어지는 운석이야.',
        },
        {
          id: 'bomb',
          label: '폭탄',
          icon: '💣',
          promptFragment: '장애물은 폭탄이야. 닿으면 펑! 터지는 효과를 넣어.',
        },
        {
          id: 'snowball',
          label: '눈덩이',
          icon: '⛄',
          promptFragment: '장애물은 굴러오는 눈덩이야.',
        },
        {
          id: 'puddle',
          label: '웅덩이',
          icon: '🕳️',
          promptFragment: '달리기 게임에서 웅덩이나 구멍을 뛰어넘어야 해.',
        },
      ],
    },
    // STEP 13-a — 가위바위보: 승부 방식 (genre=rps일 때만)
    {
      id: 'rps_rounds',
      role: 'rule',
      question: '승부는 어떻게 정할까?',
      showIf: (a) => a.genre === 'rps',
      options: [
        {
          id: 'best3',
          label: '3판 2승',
          icon: '✌️',
          promptFragment: '3판 2선승제로 해. 먼저 2번 이기는 쪽이 최종 승리하고 승리 화면을 보여줘.',
        },
        {
          id: 'best5',
          label: '5판 3승',
          icon: '🖐️',
          promptFragment: '5판 3선승제로 해. 먼저 3번 이기는 쪽이 최종 승리하고 승리 화면을 보여줘.',
        },
        {
          id: 'endless',
          label: '계속 이어서',
          icon: '♾️',
          promptFragment: '판 제한 없이 계속 이어서 하고, 승·패·비김 누적 기록을 계속 보여줘.',
        },
      ],
    },
    // STEP 13-b — 가위바위보: 상대 캐릭터 (genre=rps일 때만)
    {
      id: 'rps_opponent',
      role: 'appearance',
      question: '누구랑 대결할까?',
      showIf: (a) => a.genre === 'rps',
      options: [
        { id: 'robot', label: '로봇', icon: '🤖', promptFragment: '상대는 로봇 캐릭터야. 로봇이 가위바위보를 내는 모습을 보여줘.' },
        { id: 'cat', label: '고양이', icon: '🐱', promptFragment: '상대는 귀여운 고양이 캐릭터야. 고양이가 가위바위보를 내는 모습을 보여줘.' },
        { id: 'monster', label: '몬스터', icon: '👾', promptFragment: '상대는 장난꾸러기 몬스터 캐릭터야. 몬스터가 가위바위보를 내는 모습을 보여줘.' },
        { id: 'dino', label: '공룡', icon: '🦖', promptFragment: '상대는 아기 공룡 캐릭터야. 공룡이 가위바위보를 내는 모습을 보여줘.' },
      ],
    },
    // STEP 13-c — 짝 맞추기: 카드 그림 (genre=memory일 때만)
    {
      id: 'memory_theme',
      role: 'goal',
      question: '카드에 어떤 그림을 넣을까?',
      showIf: (a) => a.genre === 'memory',
      options: [
        { id: 'animal', label: '동물', icon: '🐶', promptFragment: '카드 그림은 귀여운 동물들(강아지·고양이·토끼·판다 등)로 해.' },
        { id: 'fruit', label: '과일', icon: '🍎', promptFragment: '카드 그림은 알록달록 과일들(사과·바나나·딸기·수박 등)로 해.' },
        { id: 'space', label: '우주', icon: '🚀', promptFragment: '카드 그림은 우주 친구들(로켓·별·행성·외계인 등)로 해.' },
        { id: 'vehicle', label: '탈것', icon: '🚗', promptFragment: '카드 그림은 탈것들(자동차·기차·비행기·배 등)로 해.' },
        { id: 'face', label: '표정 얼굴', icon: '😀', promptFragment: '카드 그림은 여러 가지 표정 얼굴(웃음·놀람·윙크 등)로 해.' },
        {
          id: 'photo',
          label: '내 사진',
          icon: '📷',
          needsPhoto: true,
          promptFragment:
            '카드 그림은 첨부한 사진으로 만들어. 사진을 canvas에 한 번만 불러와 여러 조각으로 잘라, 같은 조각 두 장씩 짝이 되게 카드 앞면에 그려.',
        },
      ],
    },
    // STEP 13-d — 짝 맞추기: 카드 수 (genre=memory일 때만)
    {
      id: 'memory_size',
      role: 'rule',
      question: '카드를 몇 장으로 할까?',
      showIf: (a) => a.genre === 'memory',
      options: [
        { id: 'easy', label: '8장 (쉬워요)', icon: '🐣', promptFragment: '카드는 8장(4쌍)으로 쉽게 해.' },
        { id: 'normal', label: '12장 (보통)', icon: '🙂', promptFragment: '카드는 12장(6쌍)으로 해.' },
        { id: 'hard', label: '16장 (어려워요)', icon: '🔥', promptFragment: '카드는 16장(8쌍)으로 어렵게 해.' },
        { id: 'choose', label: '고를 수 있게', icon: '🎚️', promptFragment: '시작 화면에서 쉬움(8장)·보통(12장)·어려움(16장)을 골라 시작할 수 있게 해.' },
      ],
    },
    // STEP 13-e — 블록 쌓기: 블록 모습
    {
      id: 'blockstack_theme',
      role: 'appearance',
      question: '블록을 어떤 모습으로 꾸밀까?',
      showIf: (a) => a.genre === 'blockstack',
      options: [
        { id: 'color', label: '알록달록 블록', icon: '🧱', promptFragment: '블록은 모양마다 선명한 색이 다른 알록달록 블록으로 꾸며.' },
        { id: 'gem', label: '반짝이는 보석', icon: '💎', promptFragment: '블록을 빛나는 보석 조각처럼 꾸며.' },
        { id: 'candy', label: '달콤한 사탕', icon: '🍬', promptFragment: '블록을 알록달록한 사탕 조각처럼 꾸며.' },
        { id: 'space', label: '우주 블록', icon: '🌌', promptFragment: '블록을 별과 행성이 그려진 우주 블록처럼 꾸며.' },
      ],
    },
    // STEP 13-f — 블록 쌓기: 난이도
    {
      id: 'blockstack_difficulty',
      role: 'flow',
      question: '블록은 얼마나 빠르게 내려올까?',
      showIf: (a) => a.genre === 'blockstack',
      options: [
        { id: 'easy', label: '천천히', icon: '🐢', promptFragment: '블록이 초반에는 천천히 내려오게 해.' },
        { id: 'normal', label: '보통 속도', icon: '🙂', promptFragment: '블록이 초반에는 보통 속도로 내려오게 해.' },
        { id: 'fast', label: '빠르게', icon: '⚡', promptFragment: '블록이 초반부터 빠르게 내려오게 해.' },
      ],
    },
    // STEP 13-g — 블록 깨기: 블록 모습
    {
      id: 'breakout_theme',
      role: 'appearance',
      question: '어떤 블록을 깨 볼까?',
      showIf: (a) => a.genre === 'breakout',
      options: [
        { id: 'rainbow', label: '무지개 블록', icon: '🌈', promptFragment: '깨는 블록은 줄마다 색이 다른 무지개 블록으로 꾸며.' },
        { id: 'space', label: '우주 블록', icon: '🪐', promptFragment: '깨는 블록을 별과 행성 모양의 우주 블록으로 꾸며.' },
        { id: 'candy', label: '사탕 블록', icon: '🍭', promptFragment: '깨는 블록을 알록달록한 사탕처럼 꾸며.' },
        { id: 'ice', label: '얼음 블록', icon: '🧊', promptFragment: '깨는 블록을 투명하고 반짝이는 얼음처럼 꾸며.' },
      ],
    },
    // STEP 13-h — 블록 깨기: 난이도
    {
      id: 'breakout_difficulty',
      role: 'flow',
      question: '어느 정도로 어렵게 할까?',
      showIf: (a) => a.genre === 'breakout',
      options: [
        { id: 'easy', label: '넓은 막대·느린 공', icon: '🐣', promptFragment: '막대를 넓게 하고 공을 느리게 움직여 쉽게 만들어.' },
        { id: 'normal', label: '보통', icon: '🙂', promptFragment: '막대 너비와 공 속도를 보통으로 만들어.' },
        { id: 'hard', label: '좁은 막대·빠른 공', icon: '🔥', promptFragment: '막대를 조금 좁게 하고 공을 빠르게 움직여 어렵게 만들어.' },
      ],
    },
    // STEP 13-i — 꼬리 키우기: 먹이
    {
      id: 'snake_food',
      role: 'goal',
      question: '무엇을 먹고 꼬리를 키울까?',
      showIf: (a) => a.genre === 'snake',
      options: [
        { id: 'fruit', label: '과일', icon: '🍎', promptFragment: '먹이는 사과·딸기 같은 알록달록한 과일이야.' },
        { id: 'star', label: '별', icon: '⭐', promptFragment: '먹이는 반짝이는 별이야.' },
        { id: 'cheese', label: '치즈', icon: '🧀', promptFragment: '먹이는 노란 치즈 조각이야.' },
        { id: 'candy', label: '사탕', icon: '🍬', promptFragment: '먹이는 달콤한 사탕이야.' },
      ],
    },
    // STEP 13-j — 꼬리 키우기: 속도
    {
      id: 'snake_difficulty',
      role: 'flow',
      question: '얼마나 빠르게 움직일까?',
      showIf: (a) => a.genre === 'snake',
      options: [
        { id: 'easy', label: '천천히', icon: '🐢', promptFragment: '처음에는 한 칸씩 천천히 움직이게 해.' },
        { id: 'normal', label: '보통 속도', icon: '🙂', promptFragment: '처음에는 한 칸씩 보통 속도로 움직이게 해.' },
        { id: 'fast', label: '빠르게', icon: '⚡', promptFragment: '처음부터 한 칸씩 빠르게 움직이게 해.' },
      ],
    },
    // STEP 13-k — 우주 슈팅: 적
    {
      id: 'shooter_enemy',
      role: 'goal',
      question: '어떤 적을 물리칠까?',
      showIf: (a) => a.genre === 'shooter',
      options: [
        { id: 'alien', label: '외계인', icon: '👽', promptFragment: '적은 위에서 내려오는 장난꾸러기 외계인이야.' },
        { id: 'meteor', label: '운석', icon: '☄️', promptFragment: '적은 위에서 내려오는 여러 크기의 운석이야.' },
        { id: 'ghost', label: '우주 유령', icon: '👻', promptFragment: '적은 둥실둥실 내려오는 귀여운 우주 유령이야.' },
        { id: 'balloon', label: '풍선', icon: '🎈', promptFragment: '적은 위쪽에서 움직이는 알록달록한 풍선이야.' },
      ],
    },
    // STEP 13-l — 우주 슈팅: 발사체
    {
      id: 'shooter_weapon',
      role: 'appearance',
      question: '무엇을 발사할까?',
      showIf: (a) => a.genre === 'shooter',
      options: [
        { id: 'laser', label: '레이저', icon: '🔴', promptFragment: '주인공은 짧고 밝은 레이저를 위로 발사해.' },
        { id: 'star', label: '별빛', icon: '🌟', promptFragment: '주인공은 반짝이는 별빛을 위로 발사해.' },
        { id: 'bubble', label: '비눗방울', icon: '🫧', promptFragment: '주인공은 둥근 비눗방울을 위로 발사해.' },
        { id: 'firework', label: '불꽃', icon: '🎆', promptFragment: '주인공은 맞으면 작은 불꽃이 퍼지는 빛을 위로 발사해.' },
      ],
    },
    // STEP 13-m — 탑 높이 쌓기: 재료
    {
      id: 'tower_material',
      role: 'appearance',
      question: '무엇으로 탑을 쌓을까?',
      showIf: (a) => a.genre === 'tower',
      options: [
        { id: 'block', label: '나무 블록', icon: '🧱', promptFragment: '탑은 따뜻한 색의 나무 블록으로 쌓아.' },
        { id: 'cake', label: '케이크', icon: '🎂', promptFragment: '탑은 크림과 과일이 올라간 케이크 층으로 쌓아.' },
        { id: 'book', label: '책', icon: '📚', promptFragment: '탑은 알록달록한 책으로 쌓아.' },
        { id: 'cloud', label: '구름', icon: '☁️', promptFragment: '탑은 폭신한 구름 조각으로 쌓아.' },
      ],
    },
    // STEP 13-n — 탑 높이 쌓기: 이동 속도
    {
      id: 'tower_speed',
      role: 'flow',
      question: '블록은 얼마나 빠르게 움직일까?',
      showIf: (a) => a.genre === 'tower',
      options: [
        { id: 'easy', label: '천천히', icon: '🐢', promptFragment: '떨어뜨릴 블록이 좌우로 천천히 움직이게 해.' },
        { id: 'normal', label: '보통 속도', icon: '🙂', promptFragment: '떨어뜨릴 블록이 좌우로 보통 속도로 움직이게 해.' },
        { id: 'fast', label: '빠르게', icon: '⚡', promptFragment: '떨어뜨릴 블록이 좌우로 빠르게 움직이게 해.' },
      ],
    },
    // STEP 13-o — 숫자 합치기: 목표
    {
      id: 'numbermerge_goal',
      role: 'goal',
      question: '어떤 숫자까지 만들어 볼까?',
      showIf: (a) => a.genre === 'numbermerge',
      options: [
        { id: '64', label: '64 (쉬워요)', icon: '🐣', promptFragment: '64 타일을 만들면 성공하게 해.' },
        { id: '128', label: '128 (보통)', icon: '🙂', promptFragment: '128 타일을 만들면 성공하게 해.' },
        { id: '256', label: '256 (어려워요)', icon: '🔥', promptFragment: '256 타일을 만들면 성공하게 해.' },
      ],
    },
    // STEP 13-p — 숫자 합치기: 타일 모습
    {
      id: 'numbermerge_theme',
      role: 'appearance',
      question: '숫자 타일을 어떻게 꾸밀까?',
      showIf: (a) => a.genre === 'numbermerge',
      options: [
        { id: 'rainbow', label: '무지개', icon: '🌈', promptFragment: '숫자가 커질수록 타일 색이 달라지는 무지개 모습으로 꾸며.' },
        { id: 'space', label: '우주', icon: '🪐', promptFragment: '숫자 타일을 별과 행성이 떠오르는 우주 모습으로 꾸며.' },
        { id: 'candy', label: '사탕', icon: '🍬', promptFragment: '숫자 타일을 알록달록한 사탕 모습으로 꾸며.' },
        { id: 'nature', label: '숲', icon: '🌿', promptFragment: '숫자 타일을 잎과 꽃이 있는 자연 모습으로 꾸며.' },
      ],
    },
    // STEP 14 — 이름 등록
    {
      id: 'scorename',
      showIf: () => GENERATION_NAME_INPUT_ENABLED,
      role: 'output',
      question: '점수판에 내 이름을 넣을까?',
      options: [
        {
          id: 'yes',
          label: '응, 이름 넣어!',
          icon: '✏️',
          needsName: true,
          promptFragment: '게임 시작 전 이름을 입력하고, 이름과 현재 실행의 최고 점수를 화면 안 점수판에 보여줘. 새로고침하면 기록은 초기화돼.',
        },
        {
          id: 'no',
          label: '아니, 그냥 점수만',
          icon: '📊',
          promptFragment: '이름 입력·이름 점수판 없이 점수만 보여줘.',
        },
      ],
    },
    // STEP 15 — 게임 오버
    {
      id: 'gameover',
      role: 'output',
      question: '게임 오버 화면은 어떻게 할까?',
      options: [
        {
          id: 'simple',
          label: '점수만 보여줘',
          icon: '📊',
          promptFragment: '게임 오버 화면에 최종 점수와 다시하기 버튼만 보여줘.',
        },
        {
          id: 'best',
          label: '최고 점수도 기록',
          icon: '🏆',
          promptFragment: '게임 오버 화면에 최종 점수, 현재 실행 중의 최고 점수, 다시하기 버튼을 보여줘. 새로고침하면 최고 점수는 초기화돼.',
        },
        {
          id: 'praise',
          label: '점수 + 칭찬 메시지',
          icon: '🎉',
          promptFragment: '게임 오버 화면에 점수에 따라 다른 칭찬 메시지와 다시하기 버튼을 보여줘.',
        },
        {
          id: 'balloon',
          label: '풍선 날아오르기',
          icon: '🎈',
          promptFragment: '게임 오버 화면에 풍선들이 하늘로 날아오르는 귀여운 애니메이션과 함께 점수와 다시하기 버튼을 보여줘.',
        },
        {
          id: 'replay',
          label: '이번 판 최고 점수 크게 보기',
          icon: '🔁',
          promptFragment: '게임 오버 화면에 이번 판 최고 점수를 크게 보여주고 다시하기 버튼을 넣어.',
        },
      ],
    },
  ],
};
