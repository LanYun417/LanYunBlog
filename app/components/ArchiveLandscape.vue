<template>
  <!-- 归档页湖景，标题侧渐隐到页面的日间或夜间底色。 -->
  <div
    class="landscape pointer-events-none absolute inset-0 -z-10 dark:brightness-60 dark:saturate-115"
    aria-hidden="true"
  >
    <svg viewBox="0 0 1080 180" class="absolute top-0 right-0 h-full w-auto max-w-none">
      <defs>
        <linearGradient id="archive-sky" x2="0" y2="1">
          <stop stop-color="#91c8fc" />
          <stop offset=".55" stop-color="#def2ff" />
          <stop offset=".8" stop-color="#fff4dc" />
        </linearGradient>
        <linearGradient id="archive-water" x2="0" y2="1">
          <stop stop-color="#cceafb" />
          <stop offset="1" stop-color="#73b7ea" />
        </linearGradient>
        <radialGradient id="archive-glow">
          <stop stop-color="#fff3bc" />
          <stop offset="1" stop-color="#fff6d6" stop-opacity="0" />
        </radialGradient>
        <path
          id="archive-fir"
          d="M0 0 -4 13 -2 12 -7 21 -4 20 -9 30 -5 28 -12 40 -7 38 -15 52 -2 49 -2 57 2 57 2 49 15 52 8 38 12 40 5 28 9 30 4 20 7 21 2 12 4 13Z"
        />
        <path id="archive-bird" d="M0 0 Q6 -1 10 5 Q14 -2 22 -3 Q15 0 10 8 Q6 2 0 0" />
      </defs>
      <path fill="url(#archive-sky)" d="M0 0H1080V180H0Z" />
      <circle cx="761" cy="72" r="124" fill="url(#archive-glow)" />
      <circle cx="761" cy="72" r="29" fill="#ffda91" />
      <path
        fill="#fff"
        opacity=".68"
        d="M282 52q50 -4 61 -12 26 -22 52 -5 14 -1 26 8 27 0 56 9ZM820 41l32 -5q22 -26 53 -7 34 -7 48 4l68 8ZM589 70l72 -5 29 -6 35 3 57 8Z"
      />
      <path
        fill="#aed6f4"
        d="M0 125 168 93 264 95 323 76 366 82 443 49 471 55 509 40 516 42 526 39 569 61 588 65 611 77 627 74 660 86 680 80 732 98 762 104 804 83 820 85 855 68 870 67 938 37 999 63 1080 53V152H0Z"
      />
      <path
        fill="#e3f6ff"
        d="m456 65 53 -25 7 2 10 -3 43 22 -30 -8 -12 2 -4 -5 -10 1 -5 -4 -13 9 3 -6ZM912 49l26 -12 45 19 -31 -7 -11 -5 -7 3 3 -5Z"
      />
      <path
        fill="#80b7ea"
        d="M0 100 191 61 274 84 330 69 399 98 436 93 464 82 507 95 532 89 550 80 571 81 596 67 626 75 659 93 685 97 721 115 798 122 845 134H0Z"
      />
      <path
        fill="#619fda"
        d="M1080 39 1036 43 1008 52 977 50 950 65 926 63 893 81 864 86 818 109 789 110 738 126 697 132H1080Z"
      />
      <path
        fill="#478acc"
        d="M0 107 145 100 255 88 310 82 382 96 427 85 441 87 476 100 489 99 545 116 598 122 624 133H0ZM1080 63 1030 78 1002 74 908 103 894 102 855 115 788 128 776 134H1080Z"
      />
      <path fill="url(#archive-water)" d="M0 131H1080V180H0Z" />
      <path
        fill="#fff4c8"
        opacity=".86"
        d="m693 131 137 0 -59 4 32 1 -56 3 40 3 -59 3 6 -3 -13 -1 18 -2 -45 -3 55 -2Z"
      />
      <path
        stroke="white"
        stroke-linecap="round"
        opacity=".74"
        d="M512 142h84m26 -5h72m-195 29h115m-35 -11h48m113 -6h32m-46 8h74m-84 10h47m28 -26h39m-184 9h32m53 25h39m21 -21h56"
      />
      <path
        fill="#265c97"
        d="M0 102 136 94 255 120 302 118 336 126 396 113 429 119 489 122 520 132 576 137 592 141H0ZM1080 87 1019 91 955 113 935 122 862 134 849 138H1080Z"
      />
      <g fill="#285f98">
        <use
          v-for="n in 46"
          :key="n"
          href="#archive-fir"
          :transform="`translate(${856 + n * 5} ${139 - n * 0.86}) scale(${((n % 7) + 3) * 0.045 + n * 0.004}) translate(0 -55)`"
        />
      </g>
      <!-- 帆船和倒影 -->
      <g transform="translate(690 148)">
        <path fill="#659ed4" opacity=".7" d="m-15 5 31 0 -9 3 7 2 -20 3 16 1 -11 2 2 -5 -9 -2Z" />
        <path fill="#294f81" d="M-19 -1H18l-6 5H-13Z" />
        <path fill="#fff" d="M1 -35 2 -3H-15Q-3 -19 1 -35ZM4 -26 15 -4H4Z" />
        <path stroke="#537aa3" d="M2 -37V0" />
        <path fill="#f28d64" d="M2 -36 -7 -33 2 -31Z" />
      </g>
      <g fill="#315b86">
        <use href="#archive-bird" transform="translate(601 42) rotate(-8) scale(.78)" />
        <use href="#archive-bird" transform="translate(636 30) rotate(14) scale(.58)" />
        <use href="#archive-bird" transform="translate(658 51) scale(.48)" />
      </g>
      <g fill="#174b81">
        <path d="M815 180Q850 166 885 168L916 158 937 156 964 140 994 141 1020 127 1080 124V180Z" />
        <use
          v-for="n in 21"
          :key="n"
          href="#archive-fir"
          :transform="`translate(${867 + n * 11} ${174 - n * 2.2}) scale(${((n % 3) + 2) * 0.06 + n * 0.022}) translate(0 -53)`"
        />
        <use href="#archive-fir" transform="translate(961 86) scale(1.18)" />
        <use href="#archive-fir" transform="translate(986 72) scale(1.54)" />
        <use href="#archive-fir" transform="translate(1053 18) scale(2.45)" />
        <use href="#archive-fir" transform="translate(1019 51) scale(1.9)" />
        <use href="#archive-fir" transform="translate(1078 54) scale(1.85)" />
      </g>
    </svg>
  </div>
</template>

<style scoped>
.landscape {
  mask-image: linear-gradient(to right, transparent 24%, black 62%);
}
@media (max-width: 1023px) {
  .landscape svg {
    right: -110px;
  }
  .landscape {
    mask-image: linear-gradient(to right, transparent 32%, black 72%);
  }
}
@media (max-width: 639px) {
  .landscape svg {
    right: -164px;
  }
  .landscape {
    mask-image: linear-gradient(to right, transparent 34%, black 85%);
  }
}
</style>
