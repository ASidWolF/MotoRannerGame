// Исполнитель звука: процедурный WebAudio (8-бит рок-музыка и 8-бит SFX, безопасен в headless)

const STEP_DUR = 60 / 148 / 4; // 148 BPM, 16-е ноты (~0.101с)
const LEAD_RIFF = [
  329.63, 0, 329.63, 392.00, 440.00, 0, 392.00, 493.88,
  329.63, 0, 587.33, 0, 493.88, 440.00, 392.00, 440.00,
  329.63, 0, 329.63, 392.00, 440.00, 493.88, 587.33, 0,
  659.25, 0, 587.33, 493.88, 440.00, 392.00, 329.63, 293.66
];
const BASS_RIFF = [
  82.41, 82.41, 0, 82.41, 98.00, 0, 110.00, 0,
  82.41, 82.41, 0, 82.41, 123.47, 0, 98.00, 110.00,
  82.41, 82.41, 0, 82.41, 98.00, 0, 110.00, 0,
  123.47, 0, 110.00, 0, 98.00, 0, 82.41, 0
];

export function createAudio({ bus, muted = false } = {}) {
  const AudioCtx = typeof AudioContext !== 'undefined'
    ? AudioContext
    : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null);

  let ctx = null;
  let musicGain = null;
  let sfxGain = null;
  let noiseBuf = null;
  let isMutedFlag = Boolean(muted);
  let destroyed = false;
  let inPlayScreen = false;
  let musicTimer = null;
  let nextNoteTime = 0;
  let stepIdx = 0;

  function ensureCtx() {
    if (destroyed || isMutedFlag || !AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
        if (typeof ctx.createGain === 'function') {
          musicGain = ctx.createGain();
          sfxGain = ctx.createGain();
          musicGain.gain.value = 0.11;
          sfxGain.gain.value = 0.26;
          musicGain.connect(ctx.destination);
          sfxGain.connect(ctx.destination);
        }
      } catch (_) {
        return null;
      }
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try { ctx.resume(); } catch (_) {}
    }
    return ctx;
  }

  function getNoise(c) {
    if (noiseBuf) return noiseBuf;
    const len = Math.floor(c.sampleRate * 0.4);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  }

  function toneAt(c, dest, f0, f1, dur, type, gainVal, t0) {
    try {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gainVal, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(dest || c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (_) {}
  }

  function noiseAt(c, dest, dur, filterType, freq, gainVal, t0) {
    try {
      const src = c.createBufferSource();
      src.buffer = getNoise(c);
      const flt = c.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(freq, t0);
      const g = c.createGain();
      g.gain.setValueAtTime(gainVal, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt);
      flt.connect(g);
      g.connect(dest || c.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    } catch (_) {}
  }

  function tone(f0, f1, dur, type = 'triangle', gainVal = 0.12, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    toneAt(c, sfxGain, f0, f1, dur, type, gainVal, c.currentTime + delay);
  }

  function noise(dur, freq = 600, gainVal = 0.14, delay = 0, filterType = 'lowpass') {
    const c = ensureCtx();
    if (!c) return;
    noiseAt(c, sfxGain, dur, filterType, freq, gainVal, c.currentTime + delay);
  }

  function powerChord(freq, dur, delay = 0, gainVal = 0.1) {
    tone(freq, freq, dur, 'square', gainVal, delay);
    tone(freq * 1.498, freq * 1.498, dur, 'sawtooth', gainVal * 0.65, delay);
  }

  function scheduleRockStep(c, step, t) {
    const dest = musicGain || c.destination;
    const lead = LEAD_RIFF[step];
    if (lead > 0) {
      toneAt(c, dest, lead, lead, STEP_DUR * 0.85, 'square', 0.24, t);
      toneAt(c, dest, lead * 1.498, lead * 1.498, STEP_DUR * 0.72, 'sawtooth', 0.1, t);
    }
    const bass = BASS_RIFF[step];
    if (bass > 0) {
      toneAt(c, dest, bass, bass, STEP_DUR * 0.9, 'triangle', 0.32, t);
    }
    // 8-бит ударные
    if (step % 8 === 0 || step % 16 === 6 || step % 16 === 14) {
      toneAt(c, dest, 150, 42, 0.085, 'sine', 0.45, t);
    }
    if (step % 8 === 4) {
      noiseAt(c, dest, 0.08, 'bandpass', 1200, 0.28, t);
      toneAt(c, dest, 190, 120, 0.05, 'triangle', 0.16, t);
    }
    if (step % 2 === 0) {
      noiseAt(c, dest, 0.025, 'highpass', 6500, 0.09, t);
    }
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function startMusic() {
    if (destroyed || isMutedFlag || !inPlayScreen) return;
    const c = ensureCtx();
    if (!c || musicTimer) return;
    nextNoteTime = c.currentTime + 0.03;
    musicTimer = setInterval(() => {
      if (destroyed || isMutedFlag || !inPlayScreen || !ctx) {
        stopMusic();
        return;
      }
      if (ctx.state === 'suspended') return;
      while (nextNoteTime < ctx.currentTime + 0.12) {
        scheduleRockStep(ctx, stepIdx, nextNoteTime);
        nextNoteTime += STEP_DUR;
        stepIdx = (stepIdx + 1) % LEAD_RIFF.length;
      }
    }, 30);
  }

  function playCoinSfx(p) {
    const streak = p && p.streak ? p.streak : 1;
    const base = 660 + Math.min(20, streak) * 18;
    tone(base, base, 0.045, 'square', 0.09, 0);
    tone(base * 1.498, base * 1.498, 0.075, 'square', 0.1, 0.04);
  }

  function playCoinTierSfx(p) {
    const tier = p && p.tier ? p.tier : 1;
    if (tier === 1) {
      powerChord(329.63, 0.1, 0, 0.1);
      powerChord(392.00, 0.1, 0.08, 0.1);
      powerChord(440.00, 0.18, 0.16, 0.12);
    } else if (tier === 2) {
      const notes = [329.63, 392.00, 493.88, 659.25];
      notes.forEach((f, i) => powerChord(f, i === 3 ? 0.22 : 0.09, i * 0.075, 0.11));
      noise(0.24, 5200, 0.14, 0.22, 'highpass');
    } else if (tier === 3) {
      const notes = [329.63, 392.00, 440.00, 493.88, 587.33, 659.25];
      notes.forEach((f, i) => powerChord(f, i === 5 ? 0.28 : 0.08, i * 0.06, 0.12));
      tone(150, 42, 0.09, 'sine', 0.18, 0);
      tone(150, 42, 0.09, 'sine', 0.18, 0.18);
      noise(0.32, 4800, 0.16, 0.28, 'highpass');
    } else {
      const notes = [329.63, 392.00, 440.00, 493.88, 587.33, 659.25, 783.99, 987.77];
      notes.forEach((f, i) => powerChord(f, 0.07, i * 0.055, 0.12));
      tone(659.25, 659.25, 0.38, 'square', 0.13, 0.44);
      tone(987.77, 987.77, 0.38, 'sawtooth', 0.1, 0.44);
      tone(1318.51, 1318.51, 0.38, 'square', 0.09, 0.44);
      noise(0.4, 4500, 0.18, 0.44, 'highpass');
    }
  }

  const unsubs = [
    bus.on('input_press', () => {
      ensureCtx();
      if (inPlayScreen && !musicTimer) startMusic();
    }),
    bus.on('screen_changed', p => {
      inPlayScreen = Boolean(p && p.screen === 'play');
      if (inPlayScreen) startMusic();
      else stopMusic();
    }),
    bus.on('ui_start', () => { inPlayScreen = true; startMusic(); }),
    bus.on('ui_resume', () => { inPlayScreen = true; startMusic(); }),
    bus.on('ui_pause', stopMusic),
    bus.on('app_hidden', stopMusic),
    bus.on('sfx_steer', () => tone(260, 340, 0.05, 'sine', 0.05)),
    bus.on('sfx_nitro', () => { tone(180, 520, 0.25, 'sawtooth', 0.09); noise(0.22, 1800, 0.08); }),
    bus.on('sfx_oil', () => tone(480, 210, 0.22, 'sawtooth', 0.08)),
    bus.on('sfx_rough', () => noise(0.12, 320, 0.11)),
    bus.on('sfx_side', () => { noise(0.14, 1500, 0.14); tone(220, 110, 0.12, 'square', 0.07); }),
    bus.on('sfx_crash', () => { noise(0.28, 420, 0.2); tone(140, 48, 0.24, 'sawtooth', 0.14); }),
    bus.on('sfx_ped', () => { tone(180, 70, 0.14, 'triangle', 0.12); tone(620, 440, 0.12, 'square', 0.05, 0.03); }),
    bus.on('sfx_pickup', () => { tone(520, 660, 0.08, 'triangle', 0.1); tone(660, 880, 0.12, 'triangle', 0.1, 0.07); }),
    bus.on('sfx_coin', playCoinSfx),
    bus.on('sfx_coin_tier', playCoinTierSfx),
    bus.on('sfx_streak_lost', () => tone(300, 95, 0.2, 'sawtooth', 0.1)),
    bus.on('sfx_buy', () => { tone(523, 659, 0.09, 'triangle', 0.11); tone(659, 880, 0.14, 'triangle', 0.12, 0.08); }),
    bus.on('sfx_cash', () => { tone(740, 988, 0.07, 'sine', 0.09); tone(988, 1318, 0.12, 'sine', 0.1, 0.06); }),
    bus.on('sfx_trap', () => { tone(780, 780, 0.08, 'square', 0.08); tone(980, 980, 0.09, 'square', 0.08, 0.1); }),
    bus.on('sfx_level', () => { tone(440, 440, 0.1, 'triangle', 0.1); tone(554, 554, 0.1, 'triangle', 0.1, 0.08); tone(659, 659, 0.18, 'triangle', 0.12, 0.16); }),
    bus.on('sfx_over', () => {
      stopMusic();
      tone(620, 320, 0.25, 'sawtooth', 0.1);
      tone(320, 140, 0.35, 'sawtooth', 0.1, 0.22);
    }),
    bus.on('mute_changed', p => {
      if (p) isMutedFlag = Boolean(p.muted);
      if (isMutedFlag) {
        stopMusic();
        if (ctx && ctx.state === 'running') {
          try { ctx.suspend(); } catch (_) {}
        }
      } else {
        if (ctx && ctx.state === 'suspended') {
          try { ctx.resume(); } catch (_) {}
        }
        if (inPlayScreen) startMusic();
      }
    })
  ];

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stopMusic();
    for (const u of unsubs) u();
    if (ctx && typeof ctx.close === 'function') {
      try { ctx.close(); } catch (_) {}
    }
    ctx = null;
    musicGain = null;
    sfxGain = null;
    noiseBuf = null;
  }

  return {
    isMuted: () => isMutedFlag,
    setMuted: val => { isMutedFlag = Boolean(val); },
    destroy
  };
}
