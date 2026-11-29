/* The curves illustrate real-time multimodal dynamics across the four research tracks. */
(() => {
  const live = new WeakMap();
  const TRACK_ORDER = ['perception', 'reasoning', 'initiative', 'duplex'];
  const TRACK_META = {
    perception: {
      index: '01 / 04',
      input: 1.12, output: .84, inFocus: 1, outFocus: .78, phase: .05,
      overlap: [0.47, 0.58, 0.048],
      inPackets:  [[.185,.064,.82], [.335,.088,1.02], [.505,.064,.52]],
      outPackets: [[.645,.074,.80], [.795,.078,.78], [.91,.045,.24]],
      probeLabels: ['AUDIO/VIDEO STREAM', 'MEMORY RETENTION', 'GROUNDED REPLY']
    },
    reasoning: {
      index: '02 / 04',
      input: 1.0, output: .95, inFocus: .96, outFocus: .90, phase: .72,
      overlap: [0.40, 0.54, 0.068],
      inPackets:  [[.165,.068,.88], [.305,.078,.94], [.405,.046,.36]],
      outPackets: [[.525,.062,.62], [.665,.084,.94], [.815,.076,.78], [.915,.042,.22]],
      probeLabels: ['SPOKEN QUERY', 'LATENT REASONING', 'THINK-IN-SPEECH']
    },
    initiative: {
      index: '03 / 04',
      input: .92, output: 1.12, inFocus: .84, outFocus: 1, phase: 1.34,
      overlap: [0.455, 0.575, 0.095],
      inPackets:  [[.165,.086,.44], [.33,.072,.46], [.49,.048,1.08], [.69,.078,.32]],
      outPackets: [[.555,.064,.76], [.705,.086,1.02], [.85,.068,.70]],
      probeLabels: ['AMBIENT CONTEXT', 'INTENT TRIGGER', 'PROACTIVE OFFER']
    },
    duplex: {
      index: '04 / 04',
      input: 1.04, output: 1.05, inFocus: 1, outFocus: 1, phase: 1.89,
      overlap: [0.405, 0.625, 0.112],
      inPackets:  [[.175,.064,.74], [.475,.076,1.04], [.60,.060,.62], [.82,.054,.30]],
      outPackets: [[.305,.076,.88], [.485,.066,.66], [.685,.086,.98], [.83,.074,.84]],
      probeLabels: ['CONCURRENT TURN', 'BARGE-IN OVERLAP', 'REVISED + ASYNC']
    }
  };

  function envelope(position, packets) {
    let result = 0;
    for (const [center, spread, amplitude] of packets) {
      const d = (position - center) / spread;
      result += amplitude * Math.exp(-d * d);
    }
    return Math.min(1.24, result);
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  window.omniDiagram = function omniDiagram(root, initialTrack, signal) {
    if (!root || signal?.aborted) return {select() {}, preview() {}};
    live.get(root)?.();
    const events = new AbortController();
    const options = {signal: events.signal};
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const canvas = root.querySelector('.od-streams');
    const plot = root.querySelector('.od-plot');
    const play = root.querySelector('[data-omni-play]');
    const indexBadge = root.querySelector('[data-od-index]');
    const overlapZone = root.querySelector('.od-overlap-zone');
    const overlapEdges = root.querySelector('.od-overlap-edges');
    const context = canvas.getContext('2d');

    const routes = [...root.querySelectorAll('[data-route]')].map(group => {
      const path = group.querySelector('.od-wire');
      const dot = group.querySelector('.od-particle');
      let halo = group.querySelector('.od-particle-halo');
      let tail = group.querySelector('.od-particle-tail');
      if (!halo && dot) {
        halo = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        halo.setAttribute('class', 'od-particle-halo');
        halo.setAttribute('r', '6.2');
        halo.setAttribute('visibility', 'hidden');
        group.insertBefore(halo, dot);
      }
      if (!tail && dot) {
        tail = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        tail.setAttribute('class', 'od-particle-tail');
        tail.setAttribute('r', '1.8');
        tail.setAttribute('visibility', 'hidden');
        group.insertBefore(tail, dot);
      }
      return {group, path, length: path.getTotalLength(), dot, halo, tail};
    });

    let key, activeRoute, playing = !motion.matches, explicitPlayback = false;
    let disposed = false, frame = 0, lastTime = null, elapsed = .52;
    let width = 0, height = 0, density = 0, samples = [], needsSize = true;

    const startKey = Object.hasOwn(TRACK_META, initialTrack) ? initialTrack : 'perception';
    const weights = {perception: 0, reasoning: 0, initiative: 0, duplex: 0};
    weights[startKey] = 1;

    const currentProfile = {
      input: TRACK_META[startKey].input,
      output: TRACK_META[startKey].output,
      inFocus: TRACK_META[startKey].inFocus,
      outFocus: TRACK_META[startKey].outFocus,
      phase: TRACK_META[startKey].phase,
      ovX1: TRACK_META[startKey].overlap[0],
      ovX2: TRACK_META[startKey].overlap[1],
      ovAlpha: TRACK_META[startKey].overlap[2]
    };

    /* Interactive hover probe & click-to-perturb acoustic cues */
    const pointer = {targetX: .5, x: .5, targetStrength: 0, strength: 0};
    const impulses = [];

    const initialRect = root.getBoundingClientRect();
    let inView = initialRect.bottom > 0 && initialRect.top < window.innerHeight;

    function refreshControl() {
      const label = playing ? 'Pause' : 'Play';
      play.dataset.playing = String(playing);
      play.querySelector('span').textContent = label;
      play.setAttribute('aria-label', label + ' animation');
      play.hidden = false;
    }

    function ready() { return !disposed && inView && !document.hidden; }

    function size() {
      if (!context || !ready()) return;
      const rect = plot.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      needsSize = false;
      if (rect.width === width && rect.height === height && dpr === density) return;
      width = rect.width;
      height = rect.height;
      density = dpr;
      if (width < 1 || height < 1) return;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      const intervals = Math.min(240, Math.max(115, Math.ceil(width / 3.2)));
      samples = Array.from({length: intervals + 1}, (_, i) => {
        const t = i / intervals;
        const inMap = {}, outMap = {};
        for (const k of TRACK_ORDER) {
          inMap[k] = envelope(t, TRACK_META[k].inPackets);
          outMap[k] = envelope(t, TRACK_META[k].outPackets);
        }
        return {x: width * t, t, phase: 15 * t + 21 * t * t, sway: 5 * t, inMap, outMap};
      });
    }

    function sampleEnvelope(point, incoming) {
      let env = 0;
      const map = incoming ? point.inMap : point.outMap;
      for (const k of TRACK_ORDER) {
        const w = weights[k];
        if (w > .001) env += map[k] * w;
      }
      if (pointer.strength > .01) {
        const dist = (point.t - pointer.x) / .085;
        env += .17 * pointer.strength * Math.exp(-dist * dist);
      }
      for (let i = 0; i < impulses.length; i++) {
        const imp = impulses[i];
        const age = elapsed - imp.born;
        if (age < 0 || age > 1.35) continue;
        const decay = Math.exp(-age * 2.6);
        const targetDelay = incoming ? 0 : .11;
        const localAge = age - targetDelay;
        if (localAge <= 0) continue;
        const waveFront = localAge * .22;
        const d = (point.t - imp.t);
        const ring = Math.exp(-Math.pow((Math.abs(d) - waveFront) / .042, 2));
        env += (incoming ? .34 : .26) * decay * ring;
      }
      return Math.min(1.42, env);
    }

    function centerYAt(t, incoming, profile) {
      if (!samples.length) return (incoming ? 82 : 137) * (height / 204);
      const idx = clamp(Math.round(t * (samples.length - 1)), 0, samples.length - 1);
      const point = samples[idx];
      const env = sampleEnvelope(point, incoming);
      const amp = incoming ? 49 * profile.input : 40 * profile.output;
      const base = incoming ? 82 : 137;
      const ratio = height / 204;
      const time = elapsed * (incoming ? .79 : .68);
      const phaseOffset = profile.phase + (incoming ? 0 : .76);
      const phase = point.phase + phaseOffset - time;
      const ribbon = .74 * Math.sin(phase + .26 * Math.sin(point.sway + .36 * time))
        + .19 * Math.sin(1.63 * phase + .30 * time);
      return (base + amp * env * ribbon) * ratio;
    }

    function updateOverlapSVG() {
      if (!overlapZone || !overlapEdges) return;
      const x1 = (currentProfile.ovX1 * 760).toFixed(1);
      const x2 = (currentProfile.ovX2 * 760).toFixed(1);
      const w = ((currentProfile.ovX2 - currentProfile.ovX1) * 760).toFixed(1);
      overlapZone.setAttribute('x', x1);
      overlapZone.setAttribute('width', w);
      overlapZone.style.opacity = currentProfile.ovAlpha.toFixed(3);
      overlapEdges.setAttribute('d', `M${x1} 10v184M${x2} 10v184`);
    }

    function drawMicroLabel(text, x, y, alpha, color = '195,222,226', align = 'center', yieldToProbe = false) {
      if (width < 390) return;
      const effectiveAlpha = yieldToProbe ? alpha * Math.max(0, 1 - pointer.strength * 2.4) : alpha;
      if (effectiveAlpha < .04) return;
      context.save();
      context.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      context.textAlign = align;
      context.textBaseline = 'middle';
      context.fillStyle = `rgba(${color},${(effectiveAlpha * .68).toFixed(3)})`;
      context.fillText(text, x, y);
      context.restore();
    }

    /* Track 1: Streaming perception — memory anchors & episodic recall arc */
    function drawPerceptionOverlay(w) {
      if (w < .02 || width < 10) return;
      const ratio = height / 204;
      const yIn = 82 * ratio;
      const yOut = 137 * ratio;
      const anchors = [0.184, 0.34];
      const recallX = 0.64 * width;

      context.save();
      for (let i = 0; i < anchors.length; i++) {
        const ax = anchors[i] * width;
        const pulse = .5 + .5 * Math.sin(elapsed * 2.1 - i * 1.1);
        /* Pinned memory cue beacon on upper input stream */
        context.strokeStyle = `rgba(165,226,228,${(w * (.34 + .22 * pulse)).toFixed(3)})`;
        context.lineWidth = 1;
        context.beginPath();
        context.arc(ax, yIn, 4.5 + pulse * 3.5, 0, Math.PI * 2);
        context.stroke();

        context.fillStyle = `rgba(210,247,248,${(w * .85).toFixed(3)})`;
        context.beginPath();
        context.arc(ax, yIn, 2.2, 0, Math.PI * 2);
        context.fill();

        /* Dashed episodic recall arc bridging past cue -> later spoken reply */
        const ctrlX = (ax + recallX) * .5;
        const ctrlY = (20 + i * 16) * ratio;
        context.strokeStyle = `rgba(176,227,228,${(w * (i === 0 ? .34 : .24)).toFixed(3)})`;
        context.lineWidth = 1;
        context.setLineDash([3, 4]);
        context.beginPath();
        context.moveTo(ax, yIn - 5);
        context.quadraticCurveTo(ctrlX, ctrlY, recallX, yOut - 10);
        context.stroke();
        context.setLineDash([]);

        /* Gliding memory-retrieval spark along the primary arc */
        if (i === 0 && !motion.matches) {
          const u = (elapsed * .32) % 1;
          const inv = 1 - u;
          const sx = inv * inv * ax + 2 * inv * u * ctrlX + u * u * recallX;
          const sy = inv * inv * (yIn - 5) + 2 * inv * u * ctrlY + u * u * (yOut - 10);
          context.fillStyle = `rgba(244,227,196,${(w * Math.sin(u * Math.PI) * .92).toFixed(3)})`;
          context.beginPath();
          context.arc(sx, sy, 2.2, 0, Math.PI * 2);
          context.fill();
        }
      }
      /* Retrieval landing ring at response onset */
      context.strokeStyle = `rgba(239,177,142,${(w * .52).toFixed(3)})`;
      context.lineWidth = 1;
      context.beginPath();
      context.arc(recallX, yOut - 10, 3.2, 0, Math.PI * 2);
      context.stroke();
      context.restore();

      drawMicroLabel('RETAINED CUE', 0.26 * width, 24 * ratio, w, '165,226,228', 'center', true);
      drawMicroLabel('RETRIEVED', recallX, 178 * ratio, w, '239,177,142', 'center');
    }

    /* Track 2: Online reasoning — compressed latent steps & thinking-in-speaking */
    function drawReasoningOverlay(w) {
      if (w < .02 || width < 10) return;
      const ratio = height / 204;
      const yMid = 109.5 * ratio;
      const yOut = 137 * ratio;
      const latentSteps = [0.425, 0.46, 0.495, 0.565, 0.625, 0.695];

      context.save();
      /* Subtle latent reasoning conduit between input and output */
      context.strokeStyle = `rgba(176,227,228,${(w * .24).toFixed(3)})`;
      context.lineWidth = 1;
      context.setLineDash([2, 3]);
      context.beginPath();
      context.moveTo(0.40 * width, 82 * ratio);
      context.lineTo(0.425 * width, yMid);
      context.lineTo(0.715 * width, yMid);
      context.stroke();
      context.setLineDash([]);

      for (let i = 0; i < latentSteps.length; i++) {
        const sx = latentSteps[i] * width;
        const phase = (elapsed * 1.45 - i * .36) % 2.4;
        const glow = Math.exp(-Math.pow((phase - .5) / .45, 2));
        const isInterleaved = i >= 3;

        /* Interleaved reasoning drops a whisper-thin tick down into active speech */
        if (isInterleaved) {
          context.strokeStyle = `rgba(239,177,142,${(w * (.22 + .35 * glow)).toFixed(3)})`;
          context.lineWidth = .9;
          context.beginPath();
          context.moveTo(sx, yMid + 4);
          context.lineTo(sx, yOut - 6);
          context.stroke();
        }

        context.fillStyle = isInterleaved
          ? `rgba(244,200,164,${(w * (.45 + .5 * glow)).toFixed(3)})`
          : `rgba(165,226,228,${(w * (.45 + .5 * glow)).toFixed(3)})`;
        context.beginPath();
        context.arc(sx, yMid, 2.3 + glow * 1.3, 0, Math.PI * 2);
        context.fill();

        if (glow > .18) {
          context.strokeStyle = isInterleaved
            ? `rgba(244,200,164,${(w * glow * .42).toFixed(3)})`
            : `rgba(165,226,228,${(w * glow * .42).toFixed(3)})`;
          context.lineWidth = .9;
          context.beginPath();
          context.arc(sx, yMid, 5.2 + glow * 2.2, 0, Math.PI * 2);
          context.stroke();
        }
      }
      context.restore();

      drawMicroLabel('LATENT STEPS', 0.46 * width, 24 * ratio, w, '165,226,228', 'center', true);
      drawMicroLabel('THINK-IN-SPEECH', 0.635 * width, 178 * ratio, w, '239,177,142', 'center');
    }

    /* Track 3: Proactive interaction — salient intent trigger ripple & unprompted offer */
    function drawInitiativeOverlay(w) {
      if (w < .02 || width < 10) return;
      const ratio = height / 204;
      const tx = 0.49 * width;
      const ty = 82 * ratio;
      const onsetX = 0.53 * width;
      const onsetY = 137 * ratio;

      context.save();
      /* Two staggered expanding acoustic/intent ripples at the salient event */
      for (let r = 0; r < 2; r++) {
        const cycle = (elapsed * .58 + r * .5) % 1;
        const radius = 4 + cycle * 24;
        const alpha = (1 - cycle) * .52 * w;
        context.strokeStyle = `rgba(246,198,158,${alpha.toFixed(3)})`;
        context.lineWidth = 1;
        context.beginPath();
        context.arc(tx, ty, radius, 0, Math.PI * 2);
        context.stroke();
      }

      /* Trigger nucleus */
      context.fillStyle = `rgba(255,224,186,${(w * .9).toFixed(3)})`;
      context.beginPath();
      context.arc(tx, ty, 2.8, 0, Math.PI * 2);
      context.fill();

      /* Clean intervention bridge from detected cue down to proactive reply */
      context.strokeStyle = `rgba(246,198,158,${(w * .55).toFixed(3)})`;
      context.lineWidth = 1.1;
      context.setLineDash([3, 3]);
      context.beginPath();
      context.moveTo(tx, ty + 4);
      context.lineTo(onsetX, onsetY - 4);
      context.stroke();
      context.setLineDash([]);

      context.fillStyle = `rgba(239,177,142,${(w * .88).toFixed(3)})`;
      context.beginPath();
      context.arc(onsetX, onsetY, 2.5, 0, Math.PI * 2);
      context.fill();
      context.restore();

      drawMicroLabel('SALIENT CUE', tx, 24 * ratio, w, '246,198,158', 'center', true);
      drawMicroLabel('PROACTIVE OFFER', 0.70 * width, 178 * ratio, w, '239,177,142', 'center');
    }

    /* Track 4: Full-duplex dialogue — barge-in coupling & async delegation rail */
    function drawDuplexOverlay(w, profile) {
      if (w < .02 || width < 10) return;
      const ratio = height / 204;
      const yOut = 137 * ratio;
      const yAsync = 179 * ratio;

      context.save();
      /* Live coupling filaments inside the barge-in overlap window */
      const couplers = [0.445, 0.495, 0.545, 0.59];
      for (let i = 0; i < couplers.length; i++) {
        const ct = couplers[i];
        const cx = ct * width;
        const y1 = centerYAt(ct, true, profile);
        const y2 = centerYAt(ct, false, profile);
        const shimmer = .35 + .65 * (.5 + .5 * Math.sin(elapsed * 2.6 - i * .85));
        const grad = context.createLinearGradient(0, y1, 0, y2);
        grad.addColorStop(0, `rgba(165,226,228,${(w * .34 * shimmer).toFixed(3)})`);
        grad.addColorStop(1, `rgba(239,177,142,${(w * .34 * shimmer).toFixed(3)})`);
        context.strokeStyle = grad;
        context.lineWidth = .95;
        context.setLineDash([2, 3]);
        context.beginPath();
        context.moveTo(cx, y1);
        context.lineTo(cx, y2);
        context.stroke();
      }
      context.setLineDash([]);

      /* Asynchronous task delegation rail branching out and merging back */
      const startX = 0.48 * width;
      const endX = 0.76 * width;
      const xA = 0.53 * width;
      const xB = 0.71 * width;
      context.strokeStyle = `rgba(165,226,228,${(w * .42).toFixed(3)})`;
      context.lineWidth = 1.05;
      context.setLineDash([4, 4]);
      context.beginPath();
      context.moveTo(startX, yOut + 4);
      context.quadraticCurveTo(startX + 10, yAsync, xA, yAsync);
      context.lineTo(xB, yAsync);
      context.quadraticCurveTo(endX - 10, yAsync, endX, yOut + 4);
      context.stroke();
      context.setLineDash([]);

      /* Traveling async worker packet along the rail */
      if (!motion.matches) {
        const u = (elapsed * .44) % 1;
        let px, py;
        if (u < .2) {
          const s = u / .2;
          px = startX + (xA - startX) * s;
          py = yOut + 4 + (yAsync - (yOut + 4)) * Math.sin(s * Math.PI * .5);
        } else if (u < .8) {
          const s = (u - .2) / .6;
          px = xA + (xB - xA) * s;
          py = yAsync;
        } else {
          const s = (u - .8) / .2;
          px = xB + (endX - xB) * s;
          py = yAsync - (yAsync - (yOut + 4)) * (1 - Math.cos(s * Math.PI * .5));
        }
        context.fillStyle = `rgba(195,244,244,${(w * .9).toFixed(3)})`;
        context.beginPath();
        context.arc(px, py, 2.2, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();

      drawMicroLabel('BARGE-IN OVERLAP', 0.515 * width, 24 * ratio, w, '235,238,220', 'center', true);
      drawMicroLabel('ASYNC DELEGATION', 0.62 * width, 192 * ratio, w, '165,226,228', 'center');
    }

    function drawImpulses() {
      if (!impulses.length) return;
      context.save();
      for (let i = impulses.length - 1; i >= 0; i--) {
        const imp = impulses[i];
        const age = elapsed - imp.born;
        if (age > 1.35) {
          impulses.splice(i, 1);
          continue;
        }
        const progress = age / 1.35;
        const alpha = Math.pow(1 - progress, 1.7) * .58;
        const r = 4 + progress * 34;
        const x = imp.t * width;
        const y = imp.yNorm * height;
        context.strokeStyle = `rgba(225,246,244,${alpha.toFixed(3)})`;
        context.lineWidth = 1.1;
        context.beginPath();
        context.arc(x, y, r, 0, Math.PI * 2);
        context.stroke();
      }
      context.restore();
    }

    function drawPointerProbe(profile) {
      if (pointer.strength < .015 || !samples.length) return;
      const gx = pointer.x * width;
      const s = pointer.strength;
      const grad = context.createLinearGradient(0, 10, 0, height - 10);
      grad.addColorStop(0, 'rgba(225,240,238,0)');
      grad.addColorStop(.5, `rgba(225,240,238,${(.24 * s).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(225,240,238,0)');

      context.save();
      context.strokeStyle = grad;
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(gx, 10);
      context.lineTo(gx, height - 10);
      context.stroke();

      /* Live sample intersection beads sitting directly on both curves */
      const yIn = centerYAt(pointer.x, true, profile);
      const yOut = centerYAt(pointer.x, false, profile);

      context.fillStyle = `rgba(178,240,242,${(.92 * s).toFixed(3)})`;
      context.beginPath();
      context.arc(gx, yIn, 3.1, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = `rgba(255,207,164,${(.92 * s).toFixed(3)})`;
      context.beginPath();
      context.arc(gx, yOut, 3.1, 0, Math.PI * 2);
      context.fill();

      /* Contextual phase pill floating subtly at the top of the hairline */
      if (width >= 380) {
        const meta = TRACK_META[key] || TRACK_META.perception;
        const label = pointer.x < currentProfile.ovX1
          ? meta.probeLabels[0]
          : pointer.x <= currentProfile.ovX2
            ? meta.probeLabels[1]
            : meta.probeLabels[2];
        const padX = clamp(gx, 66, width - 66);
        context.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
        const tw = context.measureText(label).width;
        const bw = tw + 12;
        const bh = 16;
        const bx = padX - bw * .5;
        const by = 4;
        context.fillStyle = `rgba(18,38,50,${(.82 * s).toFixed(3)})`;
        context.strokeStyle = `rgba(154,186,194,${(.42 * s).toFixed(3)})`;
        context.lineWidth = .8;
        context.beginPath();
        context.roundRect ? context.roundRect(bx, by, bw, bh, 3) : context.rect(bx, by, bw, bh);
        context.fill();
        context.stroke();
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillStyle = `rgba(232,243,242,${(.92 * s).toFixed(3)})`;
        context.fillText(label, padX, by + bh * .5 + .5);
      }
      context.restore();
    }

    function drawStream(incoming, profile) {
      const accent = incoming ? '178,236,238' : '255,207,164';
      const contour = incoming ? '123,205,211' : '239,163,123';
      const amp = incoming ? 49 * profile.input : 40 * profile.output;
      const base = incoming ? 82 : 137;
      const ratio = height / 204;
      const focus = incoming ? profile.inFocus : profile.outFocus;
      const count = width < 380 ? 23 : 33;
      const time = elapsed * (incoming ? .79 : .68);
      const phaseOffset = profile.phase + (incoming ? 0 : .76);

      context.lineJoin = 'round';
      for (let line = 0; line < count; ++line) {
        const depth = 2 * line / (count - 1) - 1;
        const edge = Math.abs(depth);
        const leading = line === 0 || line === count - 1 || line === Math.floor(count / 2);
        context.strokeStyle = leading
          ? `rgba(${accent},${(.78 * focus).toFixed(3)})`
          : `rgba(${contour},${((.36 + .16 * edge) * focus).toFixed(3)})`;
        context.lineWidth = leading ? 1.06 : (width < 380 ? .58 : .74);
        context.beginPath();
        for (let i = 0; i < samples.length; ++i) {
          const point = samples[i];
          const env = sampleEnvelope(point, incoming);
          const phase = point.phase + 1.80 * depth + phaseOffset - time;
          const ribbon = .74 * Math.sin(phase + .26 * Math.sin(point.sway + .36 * time))
            + .19 * Math.sin(1.63 * phase - depth + .30 * time) + .39 * depth;
          const y = (base + amp * env * ribbon + (1 + env) * depth) * ratio;
          if (i === 0) context.moveTo(point.x, y);
          else context.lineTo(point.x, y);
        }
        context.stroke();
      }
    }

    function stepInterpolation(dtSec) {
      const target = TRACK_META[key] || TRACK_META.perception;
      const blend = 1 - Math.exp(-dtSec * 6.2);
      currentProfile.input += (target.input - currentProfile.input) * blend;
      currentProfile.output += (target.output - currentProfile.output) * blend;
      currentProfile.inFocus += (target.inFocus - currentProfile.inFocus) * blend;
      currentProfile.outFocus += (target.outFocus - currentProfile.outFocus) * blend;
      currentProfile.phase += (target.phase - currentProfile.phase) * blend;
      currentProfile.ovX1 += (target.overlap[0] - currentProfile.ovX1) * blend;
      currentProfile.ovX2 += (target.overlap[1] - currentProfile.ovX2) * blend;
      currentProfile.ovAlpha += (target.overlap[2] - currentProfile.ovAlpha) * blend;

      for (const k of TRACK_ORDER) {
        const goal = k === key ? 1 : 0;
        weights[k] += (goal - weights[k]) * blend;
      }

      const pBlend = 1 - Math.exp(-dtSec * 10);
      pointer.x += (pointer.targetX - pointer.x) * pBlend;
      pointer.strength += (pointer.targetStrength - pointer.strength) * pBlend;
    }

    function snapProfile(trackKey) {
      const target = TRACK_META[trackKey] || TRACK_META.perception;
      currentProfile.input = target.input;
      currentProfile.output = target.output;
      currentProfile.inFocus = target.inFocus;
      currentProfile.outFocus = target.outFocus;
      currentProfile.phase = target.phase;
      currentProfile.ovX1 = target.overlap[0];
      currentProfile.ovX2 = target.overlap[1];
      currentProfile.ovAlpha = target.overlap[2];
      for (const k of TRACK_ORDER) weights[k] = k === trackKey ? 1 : 0;
    }

    function render() {
      if (!ready() || !key) return;
      if (needsSize || Math.min(window.devicePixelRatio || 1, 2) !== density) size();
      if (!playing) snapProfile(key);
      updateOverlapSVG();
      if (context && width > 0 && height > 0) {
        context.clearRect(0, 0, width, height);
        drawStream(true, currentProfile);
        drawStream(false, currentProfile);
        drawPerceptionOverlay(weights.perception);
        drawReasoningOverlay(weights.reasoning);
        drawInitiativeOverlay(weights.initiative);
        drawDuplexOverlay(weights.duplex, currentProfile);
        drawImpulses();
        drawPointerProbe(currentProfile);
        root.dataset.canvasReady = '';
      }
      if (activeRoute) {
        const speed = key === 'duplex' ? 2.5 : 3.2;
        const progress = (elapsed / speed) % 1;
        const pos = activeRoute.path.getPointAtLength(progress * activeRoute.length);
        const cx = pos.x.toFixed(2);
        const cy = pos.y.toFixed(2);
        activeRoute.dot.setAttribute('cx', cx);
        activeRoute.dot.setAttribute('cy', cy);
        if (activeRoute.halo) {
          activeRoute.halo.setAttribute('cx', cx);
          activeRoute.halo.setAttribute('cy', cy);
        }
        if (activeRoute.tail) {
          const tailProgress = (progress - .045 + 1) % 1;
          const tailPos = activeRoute.path.getPointAtLength(tailProgress * activeRoute.length);
          activeRoute.tail.setAttribute('cx', tailPos.x.toFixed(2));
          activeRoute.tail.setAttribute('cy', tailPos.y.toFixed(2));
        }
      }
    }

    function tick(now) {
      frame = 0;
      if (!playing || !ready()) { lastTime = null; return; }
      if (lastTime === null) lastTime = now;
      const deltaMs = Math.min(now - lastTime, 64);
      lastTime = now;
      if (deltaMs > 0) {
        const dtSec = deltaMs / 1000;
        elapsed += dtSec;
        stepInterpolation(dtSec);
        render();
      }
      frame = requestAnimationFrame(tick);
    }

    function sync() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      lastTime = null;
      if (!ready()) return;
      render();
      if (playing) frame = requestAnimationFrame(tick);
    }

    function preview(trackKey) {
      if (disposed) return;
      if (trackKey && Object.hasOwn(TRACK_META, trackKey) && trackKey !== key) {
        root.dataset.previewTrack = trackKey;
      } else {
        delete root.dataset.previewTrack;
      }
    }

    function select(next) {
      if (disposed || !Object.hasOwn(TRACK_META, next) || next === key) return;
      const hadKey = Boolean(key);
      key = next;
      delete root.dataset.previewTrack;
      if (!playing || !hadKey) snapProfile(key);
      root.dataset.selected = key;
      if (indexBadge) indexBadge.textContent = TRACK_META[key].index;
      for (const node of root.querySelectorAll('button[data-track]')) {
        const pressed = node.dataset.track === key;
        node.setAttribute('aria-pressed', String(pressed));
        if (pressed && hadKey && !motion.matches) {
          const glyphPath = node.querySelector('.track-glyph path');
          if (glyphPath?.animate) {
            glyphPath.animate(
              [{strokeDasharray: '1', strokeDashoffset: '1', opacity: .4}, {strokeDasharray: '1', strokeDashoffset: '0', opacity: 1}],
              {duration: 380, easing: 'cubic-bezier(.22,1,.36,1)'}
            );
          }
        }
      }
      for (const route of routes) {
        const selected = route.group.dataset.route === key;
        route.group.classList.toggle('is-current', selected);
        const vis = selected && !motion.matches ? 'visible' : 'hidden';
        route.dot.setAttribute('visibility', vis);
        route.halo?.setAttribute('visibility', vis);
        route.tail?.setAttribute('visibility', vis);
        if (selected) {
          activeRoute = route;
          if (hadKey && !motion.matches && route.path.animate) {
            route.path.style.strokeDasharray = String(route.length);
            route.path.animate(
              [{strokeDashoffset: route.length * .7, opacity: .35}, {strokeDashoffset: 0, opacity: .96}],
              {duration: 440, easing: 'cubic-bezier(.22,1,.36,1)'}
            ).onfinish = () => { route.path.style.strokeDasharray = ''; };
          }
        }
      }
      render();
    }

    /* Interactive probe & click-to-perturb on .od-plot */
    plot.style.pointerEvents = 'auto';
    plot.addEventListener('pointermove', event => {
      if (motion.matches || width < 1) return;
      const r = plot.getBoundingClientRect();
      pointer.targetX = clamp((event.clientX - r.left) / r.width, 0, 1);
      pointer.targetStrength = 1;
    }, options);
    plot.addEventListener('pointerleave', () => {
      pointer.targetStrength = 0;
    }, options);
    plot.addEventListener('pointerdown', event => {
      if (motion.matches || width < 1) return;
      const r = plot.getBoundingClientRect();
      const t = clamp((event.clientX - r.left) / r.width, .04, .96);
      const yNorm = clamp((event.clientY - r.top) / r.height, .12, .88);
      impulses.push({t, yNorm, born: elapsed});
      if (impulses.length > 5) impulses.shift();
      if (!playing) {
        playing = true;
        explicitPlayback = true;
        refreshControl();
        sync();
      }
    }, options);

    /* Hover/focus on any node previews its SVG route wire */
    for (const node of root.querySelectorAll('button[data-track]')) {
      const trackId = node.dataset.track;
      node.addEventListener('pointerenter', () => preview(trackId), options);
      node.addEventListener('pointerleave', () => preview(null), options);
      node.addEventListener('focus', () => preview(trackId), options);
      node.addEventListener('blur', () => preview(null), options);
    }

    play.addEventListener('click', () => {
      explicitPlayback = true;
      playing = !playing;
      refreshControl();
      sync();
    }, options);
    motion.addEventListener('change', event => {
      if (explicitPlayback) return;
      playing = !event.matches;
      refreshControl();
      sync();
    }, options);
    document.addEventListener('visibilitychange', sync, options);
    const observer = new IntersectionObserver(entries => {
      inView = entries[entries.length - 1].isIntersecting;
      sync();
    });
    observer.observe(root);
    const resizer = new ResizeObserver(() => {
      needsSize = true;
      if (ready()) render();
    });
    resizer.observe(plot);

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
      resizer.disconnect();
      signal?.removeEventListener('abort', dispose);
      events.abort();
      live.delete(root);
    }
    signal?.addEventListener('abort', dispose, {once: true});
    live.set(root, dispose);
    refreshControl();
    select(startKey);
    sync();
    return {select, preview};
  };
})();
