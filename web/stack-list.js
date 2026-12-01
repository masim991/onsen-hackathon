// 기본 목록은 사진과 확인된 가격을 우선 표시하고, 이름순 선택 시 언어별 이름으로 정렬한다.
// 검색 결과의 현재 페이지만 카드로 만든다.
(() => {
  const list = document.querySelector('#list');
  if (!list) return;
  const lang = (document.documentElement.lang || 'ko').slice(0, 2);
  const PAGE = 20;
  const T = { ko: ['이전', '다음', '건', '페이지', '이동'], ja: ['前へ', '次へ', '件', 'ページ', '移動'], en: ['Prev', 'Next', '', 'Page', 'Go'] }[lang] || ['Prev', 'Next', '', 'Page', 'Go'];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const collator = new Intl.Collator({ ko: 'ko', ja: 'ja', en: 'en' }[lang] || 'en', { numeric: true, sensitivity: 'base' });

  // 일본어: 한자 이름은 읽는 법이 없으므로 한국어 표기(음독)를 오십음 행·단 번호로 바꿔 정렬 키로 쓴다.
  // shortcut: 한국어 표기 기반 추정이라 드문 읽기는 어긋날 수 있음, DB에 name_kana 열이 생기면 그 값으로 교체.
  const ROW = [1, 1, 4, 3, 3, 8, 6, 5, 5, 2, 2, -1, 2, 2, 3, 1, 3, 5, 5];  // 초성 → あ0 か1 さ2 た3 な4 は5 ま6 や7 ら8 わ9
  const VOW = { 0: 0, 1: 3, 2: 0, 3: 3, 4: 4, 5: 3, 6: 4, 7: 3, 8: 4, 9: 0, 10: 3, 11: 3, 12: 4, 13: 2, 14: 4, 15: 3, 16: 1, 17: 2, 18: 2, 19: 1, 20: 1 };
  const YA = new Set([2, 3, 6, 7, 12, 17]);
  const kanaKey = ko => {
    let key = '';
    for (const ch of ko || '') {
      const c = ch.charCodeAt(0) - 0xAC00;
      if (c < 0 || c > 11171) continue;
      const cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28);
      let row = ROW[cho];
      if (row === -1) row = jung === 9 ? 9 : YA.has(jung) ? 7 : 0;
      key += row + '' + (VOW[jung] ?? 0);
      if ([4, 16, 21].includes(c % 28)) key += 'a0'; // 받침 ㄴ·ㅁ·ㅇ = ん (오십음에서 가장 뒤)
    }
    return key;
  };
  const sortKey = f => lang === 'ja' ? [kanaKey(f.nameKo) || '~', f.alt || f.name] : ['', f.name];
  const compare = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : collator.compare(a[1], b[1]));
  const photoPriceRank = f => f.shots.length ? (hasPrice(f) ? 0 : 1) : 2;

  let cards = [], renderCard, sig = '', page = 1, cols = 4;
  const pager = document.createElement('nav');
  pager.className = 'pager';
  pager.setAttribute('aria-label', T[3]);
  list.after(pager);

  const colsFor = w => (w >= 740 ? 4 : w >= 440 ? 2 : 1);

  function build() {
    list.classList.add('stacked');
    const start = (page - 1) * PAGE;
    const visible = cards.slice(start, start + PAGE);
    cols = colsFor(list.clientWidth || innerWidth);
    const rows = [];
    for (let i = 0; i < visible.length; i += cols) {
      const html = visible.slice(i, i + cols).map(({ f }) => renderCard(f)).join('');
      rows.push(`<div class="stack-row" style="--cols:${cols}">${html}</div>`);
    }
    list.innerHTML = rows.join('');
    renderPager();
  }

  function renderPager() {
    // 결과가 한 페이지(20건) 이하이면 페이지 이동 줄을 감춘다. 아래 건수 표시는 항상 걸러진 결과 전체 기준.
    const pages = Math.ceil(cards.length / PAGE);
    pager.hidden = cards.length <= PAGE;
    if (pager.hidden) { pager.textContent = ''; return; }
    const nums = new Set([1, pages]);
    for (let n = page - 2; n <= page + 2; n++) nums.add(n);
    let html = `<button type="button" data-p="${page - 1}" ${page === 1 ? 'disabled' : ''}>${T[0]}</button>`;
    let prev = 0;
    for (const n of [...nums].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b)) {
      if (n - prev > 1) html += '<span aria-hidden="true">…</span>';
      html += `<button type="button" data-p="${n}"${n === page ? ' aria-current="page"' : ''}>${n}</button>`;
      prev = n;
    }
    html += `<button type="button" data-p="${page + 1}" ${page === pages ? 'disabled' : ''}>${T[1]}</button>`;
    const from = (page - 1) * PAGE + 1, to = Math.min(page * PAGE, cards.length);
    html += `<form class="pager-jump"><label>${T[3]} <input type="number" inputmode="numeric" min="1" max="${pages}" value="${page}" aria-label="${T[3]} (1–${pages})"> / ${pages}</label><button type="submit">${T[4]}</button></form>`;
    pager.innerHTML = html + `<small>${from}–${to} / ${cards.length.toLocaleString(lang)}${T[2]}</small>`;
  }
  pager.addEventListener('submit', e => {
    e.preventDefault();
    const n = Math.min(Math.ceil(cards.length / PAGE), Math.max(1, Math.round(+e.target.querySelector('input').value) || page));
    if (n !== page) { page = n; build(); }
    list.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
  });

  pager.addEventListener('click', e => {
    const b = e.target.closest('button[data-p]');
    if (!b || b.disabled) return;
    page = +b.dataset.p;
    build();
    list.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' });
  });

  window.onsenRenderList = (results, mode, createCard, emptyHTML) => {
    renderCard = createCard;
    cards = results.map(f => ({ f, key: sortKey(f) }));
    if (!mode || mode === 'name') {
      cards.sort((a, b) => (!mode ? photoPriceRank(a.f) - photoPriceRank(b.f) : 0) || compare(a.key, b.key));
    }
    const next = results.map(f => f.id).join(',') + '|' + mode;
    if (next !== sig) { page = 1; sig = next; }
    if (cards.length) build();
    else {
      list.innerHTML = emptyHTML;
      renderPager();
    }
  };
  let rz;
  new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (cards.length && colsFor(list.clientWidth) !== cols) build(); }, 150); }).observe(list);

  // 상세 서랍: 닫기 버튼·Esc·바깥 클릭. (site.js의 state/render 사용)
  const detail = document.querySelector('#detail');
  if (detail) addEventListener('onsen:ready', () => {
    // 닫기 버튼·Esc로 닫으면 포커스를 연 카드(id로 다시 찾는다. render가 목록을 새로 만들기 때문)로 돌려 보낸다. 바깥 클릭은 클릭한 곳을 그대로 둔다.
    const close = (restore) => { const id = state.sel; state.sel = null; render(); if (restore && id) setTimeout(() => document.querySelector(`.card [data-pick="${id}"]`)?.focus({ preventScroll: true })); };
    const syncDrawer = () => {
      document.documentElement.classList.toggle('drawer-open', !detail.hidden);
      if (!detail.hidden && !detail.querySelector('.detail-close')) detail.insertAdjacentHTML('afterbegin', `<button type="button" class="detail-close" aria-label="${typeof UI === 'undefined' ? '닫기' : UI.close}">×</button>`);
    };
    new MutationObserver(syncDrawer).observe(detail, { childList: true, attributes: true, attributeFilter: ['hidden'] });
    syncDrawer(); // 주소의 #facility-… 로 처음부터 열려 있는 경우도 닫기 버튼을 넣는다
    detail.addEventListener('click', e => e.target.closest('.detail-close') && close(true));
    addEventListener('keydown', e => e.key === 'Escape' && !detail.hidden && !document.querySelector('dialog[open]') && close(true));
    // 클릭으로 상세·목록이 다시 그려지면 e.target이 DOM에서 빠지므로, 클릭 시작 시점의 경로(composedPath)로 판단한다.
    document.addEventListener('click', e => { if (!detail.hidden && !e.composedPath().some(n => n.matches && n.matches('#detail, .card, [data-doc], dialog'))) close(); });
  }, { once: true });
})();
