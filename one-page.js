(() => {
  const host = document.getElementById('edition');
  const model = JSON.parse(document.getElementById('research-data').textContent);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width: 760px)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const state = {track:'perception', paper:'audio-interaction', type:'all', year:'all'};
  const trackOrder = ['perception', 'reasoning', 'initiative', 'duplex'];
  const q = sel => host.querySelector(sel);
  const qa = sel => [...host.querySelectorAll(sel)];
  const navigation = q('#navigation');
  const bookmark = navigation.querySelector('.nav-bookmark');
  const chapters = [...navigation.querySelectorAll('a')].map(link => ({
    link, section: document.getElementById(link.hash.slice(1))
  }));
  let diagram, navFrame;
  const urlCapable = /^https?:$/.test(location.protocol);

  /* Inject sliding ink underline into .ib-types filter bar */
  const ibTypes = q('.ib-types');
  let filterInk = null;
  if (ibTypes) {
    filterInk = document.createElement('span');
    filterInk.className = 'ib-types-ink';
    filterInk.setAttribute('aria-hidden', 'true');
    ibTypes.append(filterInk);
  }

  /* Inject synchronized span indicator into Experience 2023–2027 ruler */
  const ceCv = q('#experience .ce-cv');
  const ceRuler = q('#experience .ce-ruler');
  let rulerFocus = null;
  if (ceRuler) {
    rulerFocus = document.createElement('i');
    rulerFocus.className = 'ce-ruler-focus';
    rulerFocus.setAttribute('aria-hidden', 'true');
    ceRuler.append(rulerFocus);
  }

  function syncFilterInk() {
    if (!ibTypes || !filterInk) return;
    const activeBtn = ibTypes.querySelector('button[aria-pressed="true"]');
    if (!activeBtn || activeBtn.offsetWidth === 0) return;
    ibTypes.style.setProperty('--filter-x', activeBtn.offsetLeft + 'px');
    ibTypes.style.setProperty('--filter-w', activeBtn.offsetWidth + 'px');
    ibTypes.dataset.barReady = '';
  }

  function setMenu(open) {
    document.body.classList.toggle('menu-open',open);
    const toggle=q('.menu-toggle');
    toggle.setAttribute('aria-expanded',String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    q('main').inert=open;
    q('.site-colophon').inert=open;
    if (open) q('#navigation [aria-current]')?.focus();
  }
  function closeMenu() { setMenu(false); }
  function text(key, value) { q('[data-text="'+key+'"]').textContent=value; }
  const movement = new Map();
  const entrance = {
    title: {opacity: .35, transform: 'translateY(12px)', clipPath: 'inset(-10% -2% 64% -2%)'},
    text:  {opacity: .35, transform: 'translateY(8px)'},
    row:   {opacity: .4, transform: 'translateY(11px)'},
    left:  {opacity: .48, transform: 'translateX(-13px)'},
    right: {opacity: .48, transform: 'translateX(13px)'},
    chart: {opacity: .45, transform: 'translateX(-6px)'},
    media: {opacity: .78, clipPath: 'inset(0 0 79% 0)'}
  };
  const inkEase = 'cubic-bezier(.2,.76,.23,1)';

  function playMotion(el, from, duration, delay, id) {
    if (reduced.matches || !el?.animate) return;
    movement.get(el)?.cancel();
    const to = {opacity: 1};
    if (from.transform) to.transform = 'none';
    if (from.clipPath) to.clipPath = 'inset(-2% -2% -5% -2%)';
    const animation = el.animate([from, to], {duration, delay, easing: inkEase, fill: 'backwards', id});
    movement.set(el, animation);
    const release = () => { if (movement.get(el) === animation) movement.delete(el); };
    animation.onfinish = release;
    animation.oncancel = release;
  }
  reduced.addEventListener('change', event => {
    if (!event.matches) return;
    for (const animation of movement.values()) animation.cancel();
    movement.clear();
    for (const el of qa('.is-entered')) el.classList.remove('is-entered');
  });
  function animate(elements) {
    elements.forEach((el, i) => playMotion(el, entrance.text, 290, i * 30, 'page-change'));
  }

  function closeDialogSmoothly(dialog) {
    if (!dialog || !dialog.open) return;
    if (reduced.matches) { dialog.close(); return; }
    dialog.dataset.closing = '';
    setTimeout(() => {
      delete dialog.dataset.closing;
      dialog.close();
    }, 150);
  }

  function choose(track, paper, motion=false) {
    const previousTrack = state.track, previousPaper = state.paper;
    const t=model.tracks[track] || model.tracks.perception;
    state.track=Object.hasOwn(model.tracks,track)?track:'perception';
    const entry=t.works.find(w=>w.id===paper)||t.works[0];
    state.paper=entry.id;
    const p=model.papers[entry.id];
    diagram?.select(state.track);
    q('#track-reader').dataset.activeTrack=state.track;
    if (state.track !== previousTrack) {
      const glyph = q('.od-node[data-track="'+state.track+'"] .track-glyph');
      const cloned = glyph.cloneNode(true);
      q('.track-label .track-glyph').replaceWith(cloned);
      if (motion && !reduced.matches) {
        const gp = cloned.querySelector('path');
        if (gp?.animate) {
          gp.animate(
            [{strokeDasharray: '1', strokeDashoffset: '1', opacity: .35}, {strokeDasharray: '1', strokeDashoffset: '0', opacity: 1}],
            {duration: 360, easing: inkEase}
          );
        }
      }
    }
    const trackIdx = Math.max(0, trackOrder.indexOf(state.track));
    const counterEl = q('[data-text="track-counter"]');
    if (counterEl) counterEl.textContent = '0' + (trackIdx + 1) + ' / 0' + trackOrder.length;
    text('track-title',t.title); text('question',t.question); text('description',t.description);
    const tagList = q('[data-track-tags]');
    if (tagList && Array.isArray(t.tags)) {
      tagList.replaceChildren(...t.tags.map(label => {
        const li = document.createElement('li');
        li.textContent = label;
        return li;
      }));
      if (motion && state.track !== previousTrack && !reduced.matches) {
        [...tagList.children].forEach((li, i) => {
          playMotion(li, {opacity: .25, transform: 'translateY(4px)'}, 260, 40 + i * 45, 'tag-swap');
        });
      }
    }
    const count=t.works.length;
    text('evidence-track',t.title);
    text('work-link','View '+count+' related publication'+(count===1?'':'s'));
    const group=q('.paper-choices');
    if (group.dataset.track !== state.track) {
      const buttons = t.works.map(w=>{
        const b=document.createElement('button'); b.type='button';b.dataset.selectPaper=w.id;
        const name=document.createElement('span'), imprint=document.createElement('small');
        name.textContent=model.papers[w.id].name;imprint.textContent=model.papers[w.id].venue+' '+model.papers[w.id].year;
        b.append(name,imprint);return b;
      });
      group.replaceChildren(...buttons);
      group.dataset.track=state.track;
      if (motion && !reduced.matches) {
        buttons.forEach((b, i) => playMotion(b, {opacity: .35, transform: 'translateY(4px)'}, 240, i * 32, 'choice-swap'));
      }
    }
    for(const b of qa('[data-select-paper]')) b.setAttribute('aria-pressed',String(b.dataset.selectPaper===entry.id));
    text('paper',p.name);text('imprint',p.venue+' '+p.year);text('role',p.role);
    text('relation',entry.relation);text('figcaption',p.figcaption);
    q('[data-record-link]').setAttribute('href','#paper-'+entry.id);
    const image=q('[data-current-figure]');image.alt=p.figcaption;
    if(image.getAttribute('src')!==p.figure){
      const original=document.querySelector('#paper-'+entry.id+' .ib-figure img');
      if(original){image.setAttribute('width',original.getAttribute('width'));image.setAttribute('height',original.getAttribute('height'));}
      image.src=p.figure;
      if (motion && !reduced.matches) {
        playMotion(image, {opacity: .42, transform: 'scale(.988)'}, 320, 0, 'figure-swap');
      }
    }
    q('[data-zoom]').setAttribute('href',p.figure);
    if (motion && state.track !== previousTrack) animate([q('.question-copy')]);
    if (motion && (state.track !== previousTrack || state.paper !== previousPaper)) {
      animate([q('.evidence-note'), q('.evidence-figure figcaption')]);
    }
  }

  function applyFilter(withMotion=false) {
    const rows=qa('#bibliography .archive-item');
    const positions = new Map();
    const animateResults = withMotion && !reduced.matches;
    if (animateResults) {
      for (const row of rows) {
        if (!row.hidden) positions.set(row, row.getBoundingClientRect().top);
      }
    }
    let count=0;
    for(const row of rows) {
      row.hidden=(state.type!=='all' && row.dataset.type!==state.type) || (state.year!=='all' && row.dataset.year!==state.year);
      if(!row.hidden)count++;
    }
    for(const button of qa('[data-filter]'))button.setAttribute('aria-pressed',String(button.dataset.filter===state.type));
    q('#year').value=state.year;
    q('#filter-result').textContent='Showing '+count+' publication'+(count===1?'':'s');
    q('.no-results').hidden=count>0;
    for(const year of qa('.ib-year'))year.hidden=!year.querySelector('.archive-item:not([hidden])');
    q('.filter-bar').hidden=false;
    requestAnimationFrame(syncFilterInk);
    if (animateResults) {
      let sequence = 0;
      for (const row of rows) {
        if (row.hidden) continue;
        const bounds = row.getBoundingClientRect();
        if (bounds.top >= innerHeight || bounds.bottom <= 0) continue;
        const previous = positions.get(row);
        const dy = previous === undefined ? 12 : Math.max(-48, Math.min(48, previous - bounds.top));
        if (Math.abs(dy) < 1 && previous !== undefined) continue;
        row.classList.add('has-arrived');
        const from = {opacity: previous === undefined ? .36 : .8, transform: 'translateY('+dy+'px)'};
        playMotion(row.querySelector('summary'), from, 340, Math.min(sequence++, 3)*30, 'page-filter');
      }
      if (count === 0) playMotion(q('.no-results'), entrance.text, 280, 0, 'page-filter');
    }
  }

  function stateUrl(hash) {
    const u=new URL(location.href);
    u.searchParams.delete('lang');
    for(const [name,value,normal] of [['track',state.track,'perception'],['work',state.paper,model.tracks[state.track].works[0].id],['type',state.type,'all'],['year',state.year,'all']]) {
      if(value===normal)u.searchParams.delete(name);else u.searchParams.set(name,value);
    }
    u.hash=hash;return u;
  }
  function remember(mode='replace',hash=location.hash) {
    const u=stateUrl(hash);
    if(urlCapable && u.href!==location.href)history[mode==='push'?'pushState':'replaceState'](null,'',u.href);
  }
  function setupDiagram() {
    const animationLife = new AbortController();
    diagram=window.omniDiagram(q('.omni-diagram'),state.track,animationLife.signal);
  }

  function revealSections() {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => {
      let rowIndex = 0;
      for (const {isIntersecting, target} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (target.classList.contains('has-arrived')) continue;
        target.classList.add('has-arrived');
        if (reduced.matches) continue;
        target.classList.add('is-entered');
        const parts = target.hasAttribute('data-motion') ? [target] : target.querySelectorAll('[data-motion]');
        const rowDelay = target.matches('.ib-record,.ce-tenure') ? Math.min(rowIndex++, 3) * 35 : 0;
        parts.forEach((part, i) => {
          if (part.closest('[data-enter]') !== target || part.matches(':focus-within')) return;
          const type = part.dataset.motion;
          const delay = type === 'media' ? 55 : Math.min(i, 4)*42 + rowDelay;
          const duration = type === 'media' ? 670 : type === 'title' ? 520 : 440;
          playMotion(part, entrance[type], duration, delay, 'page-arrival');
        });
      }
    }, {threshold: 0, rootMargin: '0px 0px -3% 0px'});
    for (const section of qa('[data-enter]')) observer.observe(section);
  }

  function closeNotesOutside(target) {
    for (const note of qa('.reading-note[open]')) {
      if (!note.contains(target)) note.open = false;
    }
  }

  function spotlightRecord(row) {
    if (!row || reduced.matches) return;
    row.classList.remove('is-spotlighted');
    void row.offsetWidth;
    row.classList.add('is-spotlighted');
    setTimeout(() => row.classList.remove('is-spotlighted'), 1700);
  }

  function openRecord(id, highlight=false) {
    const row=document.getElementById('paper-'+id);
    if(!row)return;
    if(state.type!=='all' && state.type!==row.dataset.type)state.type='all';
    if(state.year!=='all' && state.year!==row.dataset.year)state.year='all';
    applyFilter();
    row.open=true;
    if (highlight) spotlightRecord(row);
  }

  function fragment(hash, scroll=false, smooth=false) {
    const id=hash.slice(1);
    if(!id)return;
    const isPaper = id.startsWith('paper-');
    if(isPaper)openRecord(id.slice(6), !scroll || smooth);
    const el=document.getElementById(id);
    if(scroll && el) {
      el.scrollIntoView({block:'start', behavior: smooth && !reduced.matches ? 'smooth' : 'instant'});
    }
  }

  function fromAddress(initial=false) {
    const u=new URL(location.href);
    let track=u.searchParams.get('track'), paper=u.searchParams.get('work');
    const group=model.tracks;
    if(!Object.hasOwn(group,track))track=Object.keys(group).find(key=>group[key].works.some(w=>w.id===paper))||'perception';
    state.type=['paper','report'].includes(u.searchParams.get('type'))?u.searchParams.get('type'):'all';
    state.year=['2025','2026'].includes(u.searchParams.get('year'))?u.searchParams.get('year'):'all';
    if(!diagram)setupDiagram();
    choose(track,paper);applyFilter();closeMenu();
    if(initial && !u.hash && ['samsr','jit-agent'].includes(paper))u.hash='#paper-'+paper;
    fragment(u.hash,initial);
    remember('replace',u.hash);askNav();
  }

  function askNav(){
    if(navFrame)return;
    navFrame=requestAnimationFrame(()=>{
      navFrame = 0;
      const threshold = Math.min(210, innerHeight * .32);
      const tops = chapters.map(({section}) => section.getBoundingClientRect().top);
      const pageBottom = document.documentElement.scrollHeight - scrollY;
      const atEnd = scrollY > 0 && pageBottom <= innerHeight + 3;
      const scrollRange = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      const header = navigation.closest('.site-header');
      header.style.setProperty('--page-progress', Math.min(1, Math.max(0, scrollY/scrollRange)).toFixed(4));
      header.toggleAttribute('data-scrolled', scrollY > 8);
      let active = 0;
      for (let i = 1; i < chapters.length; i++) {
        if (tops[i] < threshold || atEnd) active = i;
      }
      const link = chapters[active].link;
      if (!link.hasAttribute('aria-current')) {
        navigation.querySelector('[aria-current]')?.removeAttribute('aria-current');
        link.setAttribute('aria-current','location');
      }
      if (mobile.matches) return;
      const start = active === 0 ? -scrollY : tops[active] - threshold;
      const end = active + 1 < chapters.length ? tops[active + 1] - threshold : pageBottom - innerHeight;
      const progress = atEnd ? 1 : Math.max(0, Math.min(1, -start / Math.max(1, end - start)));
      bookmark.style.setProperty('--link-width', link.offsetWidth+'px');
      bookmark.style.setProperty('--chapter-fill', (.2 + .8 * progress).toFixed(3));
      bookmark.style.transform = 'translateX('+link.offsetLeft+'px)';
      if (navigation.hasAttribute('data-measured')) navigation.dataset.slide='';
      navigation.dataset.measured='';
      syncFilterInk();
    });
  }

  /* ------------------------------------------------------------------------
     SUBTLE INTERACTIVE ENHANCEMENTS
     ------------------------------------------------------------------------ */
  /* 1. Gliding shared hover pill on #navigation */
  navigation.addEventListener('pointerover', event => {
    if (mobile.matches || reduced.matches || !finePointer.matches) return;
    const link = event.target.closest('a');
    if (!link || !navigation.contains(link)) return;
    navigation.dataset.hoverReady = '';
    navigation.style.setProperty('--nav-hover-x', link.offsetLeft + 'px');
    navigation.style.setProperty('--nav-hover-w', link.offsetWidth + 'px');
    navigation.style.setProperty('--nav-hover-o', '1');
  });
  navigation.addEventListener('pointerleave', () => {
    navigation.style.setProperty('--nav-hover-o', '0');
  });

  /* 2. Whisper-subtle 3D print tilt on the inline portrait */
  const portrait = q('.inline-portrait');
  if (portrait) {
    portrait.addEventListener('pointermove', event => {
      if (reduced.matches || !finePointer.matches) return;
      const r = portrait.getBoundingClientRect();
      const nx = (event.clientX - r.left) / r.width - .5;
      const ny = (event.clientY - r.top) / r.height - .5;
      const rx = (-ny * 3.4).toFixed(2);
      const ry = (nx * 3.4).toFixed(2);
      portrait.style.transform = `perspective(720px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-1.5px)`;
    });
    portrait.addEventListener('pointerleave', () => {
      portrait.style.transform = '';
    });
  }

  /* 3. Staggered reveal inside inner disclosure bodies (.ib-record & .bulletin-archive) */
  host.addEventListener('toggle', event => {
    const details = event.target;
    if (reduced.matches || !details.open) return;
    if (details.matches('.ib-record')) {
      const children = details.querySelectorAll('.ib-record-body > *');
      children.forEach((child, i) => {
        playMotion(child, {opacity: .35, transform: 'translateY(5px)'}, 260, i * 28, 'bib-unfold');
      });
    } else if (details.matches('.bulletin-archive')) {
      const items = details.querySelectorAll('.ce-archive-list > li');
      items.forEach((item, i) => {
        playMotion(item, {opacity: .32, transform: 'translateY(6px)'}, 260, Math.min(i, 6) * 26, 'archive-unfold');
      });
    }
  }, true);

  /* 4. Experience tenure hover projects its date span onto the 2023–2027 ruler */
  if (ceCv && rulerFocus) {
    for (const tenure of qa('#experience .ce-tenure')) {
      const plot = tenure.querySelector('.ce-plot');
      if (!plot) continue;
      const showSpan = () => {
        const from = parseFloat(plot.style.getPropertyValue('--from')) || 0;
        const through = parseFloat(plot.style.getPropertyValue('--through')) || 0;
        ceCv.style.setProperty('--ruler-from', from.toFixed(3) + '%');
        ceCv.style.setProperty('--ruler-span', Math.max(2, through - from).toFixed(3) + '%');
        ceCv.dataset.hoverSpan = '';
      };
      const hideSpan = () => {
        delete ceCv.dataset.hoverSpan;
      };
      tenure.addEventListener('pointerenter', showSpan);
      tenure.addEventListener('pointerleave', hideSpan);
      tenure.addEventListener('focusin', showSpan);
      tenure.addEventListener('focusout', hideSpan);
    }
  }

  /* ------------------------------------------------------------------------
     MAIN DELEGATED CLICK & KEYBOARD HANDLERS
     ------------------------------------------------------------------------ */
  host.addEventListener('click', event=>{
    const target=event.target.closest('button,a');
    if(!target || (target.tagName==='A' && (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0)))return;
    if(target.matches('.menu-toggle')){
      setMenu(target.getAttribute('aria-expanded')!=='true');return;
    }
    if(target.hasAttribute('data-copy-wechat')){
      const wx = target.getAttribute('data-copy-wechat');
      const label = target.querySelector('[data-copy-label]');
      const done = () => {
        target.dataset.copied = '';
        if (label) label.textContent = 'Copied ✓';
        clearTimeout(target._timer);
        target._timer = setTimeout(() => {
          delete target.dataset.copied;
          if (label) label.textContent = 'Copy ID';
        }, 1800);
      };
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(wx).then(done);
      } else {
        const ta = document.createElement('textarea');
        ta.value = wx;
        document.body.append(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      }
      return;
    }
    if(target.hasAttribute('data-track')){
      choose(target.dataset.track,null,true);remember('push','#research');return;
    }
    if(target.hasAttribute('data-track-step')){
      const step = Number(target.dataset.trackStep) || 1;
      const cur = Math.max(0, trackOrder.indexOf(state.track));
      const nextTrack = trackOrder[(cur + step + trackOrder.length) % trackOrder.length];
      choose(nextTrack,null,true);remember('push','#research');return;
    }
    if(target.hasAttribute('data-select-paper')){
      choose(state.track,target.dataset.selectPaper,true);remember('push','#evidence');return;
    }
    if(target.hasAttribute('data-filter')||target.hasAttribute('data-reset')){
      state.type=target.dataset.filter||'all';if(target.hasAttribute('data-reset'))state.year='all';
      applyFilter(true);remember('replace','#bibliography');return;
    }
    if(target.hasAttribute('data-zoom')){
      event.preventDefault();const dialog=q('#figure-dialog');const img=new Image();dialog.querySelector('.zoom-scroll').replaceChildren(img);
      img.src=target.getAttribute('href');img.alt=q('[data-current-figure]').alt;
      dialog.querySelector('h2').textContent=model.papers[state.paper].name;
      dialog.showModal();return;
    }
    if(target.hasAttribute('data-dialog')){document.getElementById(target.dataset.dialog).showModal();return;}
    if(target.hasAttribute('data-close')){closeDialogSmoothly(target.closest('dialog'));return;}
    const ref=target.getAttribute('href');
    if(ref?.startsWith('#')){
      event.preventDefault();
      closeMenu();
      fragment(ref, true, true);
      remember('push', ref);
      return;
    }
  });

  host.addEventListener('change',event=>{
    if(event.target.id==='year'){
      state.year=event.target.value;applyFilter(true);remember('replace','#bibliography');
    }
  });
  host.addEventListener('click',event=>{
    const d=event.target;
    if(d.tagName!=='DIALOG')return;
    const b=d.getBoundingClientRect();
    if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)closeDialogSmoothly(d);
  });
  document.addEventListener('pointerdown', event => closeNotesOutside(event.target));
  document.addEventListener('focusin', event => closeNotesOutside(event.target));
  document.addEventListener('keydown',event=>{
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.metaKey && !event.ctrlKey && !event.altKey) {
      const researchEl = q('#research');
      if (researchEl && researchEl.contains(document.activeElement) && !document.activeElement.matches('select,input,textarea')) {
        event.preventDefault();
        const dir = event.key === 'ArrowRight' ? 1 : -1;
        const cur = Math.max(0, trackOrder.indexOf(state.track));
        const nextTrack = trackOrder[(cur + dir + trackOrder.length) % trackOrder.length];
        choose(nextTrack, null, true);
        remember('push', '#research');
        return;
      }
    }
    if (event.key === 'Escape') {
      const note = q('.reading-note[open]');
      if (note) {
        note.open = false;
        note.querySelector('summary').focus({preventScroll: true});
        return;
      }
    }
    if(event.key==='Escape'&&document.body.classList.contains('menu-open')){closeMenu();q('.menu-toggle').focus();}
    if(event.key==='Tab'&&document.body.classList.contains('menu-open')){
      const first=q('.wordmark'),last=q('.menu-toggle');
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  mobile.addEventListener('change',()=>{if(!mobile.matches)closeMenu();});
  window.addEventListener('scroll',askNav,{passive:true});
  window.addEventListener('resize',askNav,{passive:true});
  if ('ResizeObserver' in window) new ResizeObserver(askNav).observe(q('main'));
  document.fonts.ready.then(() => { askNav(); syncFilterInk(); });
  window.addEventListener('hashchange',()=>{fragment(location.hash);remember();askNav();});
  window.addEventListener('popstate',()=>fromAddress());
  fromAddress(true);
  revealSections();
})();
