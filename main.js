/* ==========================================================================
   PORTFOLIO ENGINE — GSAP, SCROLLTRIGGER & LENIS
   Brand Designer & Art Director
   Smooth scroll, rhythmic parallax, magnetic cursor, micro-interactions
   ========================================================================== */

function initPaperGrain() {
  const canvas = document.getElementById('paper-grain-canvas');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let resizeTimer = null;

  function drawPaperGrain() {
    const w = Math.min(window.innerWidth, 1920);
    const h = Math.min(window.innerHeight, 1080);
    canvas.width = w;
    canvas.height = h;

    const imageData = ctx.createImageData(w, h);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 256);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);
  }

  drawPaperGrain();
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(drawPaperGrain, 200);
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initPaperGrain();
  const getScrollbarWidth = () => {
    const outer = document.createElement('div');
    outer.style.cssText = 'visibility:hidden;overflow:scroll;position:absolute;top:-9999px;width:100px;height:100px;';
    document.body.appendChild(outer);
    const width = outer.offsetWidth - outer.clientWidth;
    outer.remove();
    return Math.max(0, width);
  };
  // 1. Accessibility: Check for prefers-reduced-motion
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initPreloader({ onStartSiteReveal, onStartHeaderReveal } = {}) {
    const preloader = document.getElementById('site-preloader');
    if (!preloader) {
      initHeaderReveal({ autoPlay: true });
      initSiteReveal({ autoPlay: true });
      return;
    }

    const loader = document.getElementById('preloader-loader');
    const riseWrap = document.getElementById('preloader-rise-wrap');
    const riseWave = document.getElementById('preloader-rise-wave');
    const textMask = document.getElementById('preloader-text-mask');
    const percent = document.getElementById('preloader-percent');
    const revealPercent = preloader.querySelector('[data-preloader-percent]');
    const splitCanvas = document.getElementById('preloader-split-canvas');

    if (!loader || !riseWrap || !riseWave || !textMask) return;

    initHeaderReveal({ autoPlay: false });
    initSiteReveal({ autoPlay: false });
    const hasVerticalScroll = document.documentElement.scrollHeight > window.innerHeight;
    const sbw = hasVerticalScroll ? getScrollbarWidth() : 0;
    document.documentElement.style.setProperty('--preloader-sbw', `${sbw}px`);
    document.documentElement.classList.add('is-preloading');

    if (prefersReducedMotion || typeof gsap === 'undefined') {
      preloader.style.display = 'none';
      document.documentElement.classList.remove('is-preloading');
      document.documentElement.style.removeProperty('--preloader-sbw');
      if (onStartSiteReveal) onStartSiteReveal();
      if (onStartHeaderReveal) onStartHeaderReveal();
      initHeaderReveal({ autoPlay: true });
      initSiteReveal({ autoPlay: true });
      return;
    }

    riseWrap.style.top = '0px';
    riseWrap.style.bottom = 'auto';
    gsap.set(riseWrap, { x: 0, y: window.innerHeight * 1.05 });
    gsap.set(riseWave, { xPercent: 0 });
    gsap.set(textMask, { clipPath: 'inset(100% 0px 0px 0px)' });

    const progress = { value: 0 };
    const vh = window.innerHeight;
    const midStart = vh + vh * 0.045;
    const midEnd = -vh * 0.07;
    const midOffset = (vh * 1.2) * (65 / 1200);

    function applyRise(p) {
      const mid = midStart + (midEnd - midStart) * p;
      const currentY = mid - midOffset;
      riseWrap.style.transform = `translate3d(0, ${currentY}px, 0)`;
    }

    applyRise(0);

    const state = { p: 0 };
    const waveLoop = gsap.to(riseWave, {
      xPercent: -50,
      duration: 1.5,
      ease: 'none',
      repeat: -1,
    });

    let splitShader = null;
    let onSplitResize = null;
    let siteRevealStarted = false;
    let headerRevealStarted = false;

    function cleanup() {
      waveLoop.kill();
      if (onSplitResize) {
        window.removeEventListener('resize', onSplitResize);
        onSplitResize = null;
      }
      if (splitShader) {
        splitShader.dispose();
        splitShader = null;
      }
      if (splitCanvas) splitCanvas.style.display = 'none';
      preloader.style.display = 'none';
      document.documentElement.classList.remove('is-preloading');
      document.documentElement.style.removeProperty('--preloader-sbw');
      if (!siteRevealStarted) {
        siteRevealStarted = true;
        if (onStartSiteReveal) onStartSiteReveal();
      }
      if (!headerRevealStarted) {
        headerRevealStarted = true;
        if (onStartHeaderReveal) onStartHeaderReveal();
      }
    }

    const SPLIT_RGB = [242 / 255, 164 / 255, 102 / 255];
    const SEAM_RGB = [255 / 255, 252 / 255, 248 / 255];
    const NOISE_SCALE_X_UNIT = 375 / 40;
    const NOISE_SCALE_Y_UNIT = 812 / 40;

    const VERT_SRC = `
      attribute vec2 aPos;
      varying vec2 vUv;
      void main() {
        vUv = aPos * 0.5 + 0.5;
        gl_Position = vec4(aPos, 0.0, 1.0);
      }
    `;

    const FRAG_SRC = `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif

      varying vec2 vUv;
      uniform float uProgress;
      uniform float uSeam;
      uniform float uResY;
      uniform float uWidth;
      uniform float uSplit;
      uniform float uScaleX;
      uniform float uScaleY;
      uniform vec3 uColor;
      uniform vec3 uSeamColor;

      vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
      vec4 fade(vec4 t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }

      float cnoise(vec4 P) {
        vec4 Pi0 = floor(P);
        vec4 Pi1 = Pi0 + 1.0;
        Pi0 = mod(Pi0, 289.0);
        Pi1 = mod(Pi1, 289.0);
        vec4 Pf0 = fract(P);
        vec4 Pf1 = Pf0 - 1.0;
        vec4 ix = vec4(Pi0.x, Pi1.x, Pi0.x, Pi1.x);
        vec4 iy = vec4(Pi0.yy, Pi1.yy);
        vec4 iz0 = Pi0.zzzz;
        vec4 iz1 = Pi1.zzzz;
        vec4 iw0 = Pi0.wwww;
        vec4 iw1 = Pi1.wwww;

        vec4 ixy = permute(permute(ix) + iy);
        vec4 ixy0 = permute(ixy + iz0);
        vec4 ixy1 = permute(ixy + iz1);
        vec4 ixy00 = permute(ixy0 + iw0);
        vec4 ixy01 = permute(ixy0 + iw1);
        vec4 ixy10 = permute(ixy1 + iw0);
        vec4 ixy11 = permute(ixy1 + iw1);

        vec4 gx00 = ixy00 / 7.0;
        vec4 gy00 = floor(gx00) / 7.0;
        vec4 gz00 = floor(gy00) / 6.0;
        gx00 = fract(gx00) - 0.5;
        gy00 = fract(gy00) - 0.5;
        gz00 = fract(gz00) - 0.5;
        vec4 gw00 = vec4(0.75) - abs(gx00) - abs(gy00) - abs(gz00);
        vec4 sw00 = step(gw00, vec4(0.0));
        gx00 -= sw00 * (step(0.0, gx00) - 0.5);
        gy00 -= sw00 * (step(0.0, gy00) - 0.5);

        vec4 gx01 = ixy01 / 7.0;
        vec4 gy01 = floor(gx01) / 7.0;
        vec4 gz01 = floor(gy01) / 6.0;
        gx01 = fract(gx01) - 0.5;
        gy01 = fract(gy01) - 0.5;
        gz01 = fract(gz01) - 0.5;
        vec4 gw01 = vec4(0.75) - abs(gx01) - abs(gy01) - abs(gz01);
        vec4 sw01 = step(gw01, vec4(0.0));
        gx01 -= sw01 * (step(0.0, gx01) - 0.5);
        gy01 -= sw01 * (step(0.0, gy01) - 0.5);

        vec4 gx10 = ixy10 / 7.0;
        vec4 gy10 = floor(gx10) / 7.0;
        vec4 gz10 = floor(gy10) / 6.0;
        gx10 = fract(gx10) - 0.5;
        gy10 = fract(gy10) - 0.5;
        gz10 = fract(gz10) - 0.5;
        vec4 gw10 = vec4(0.75) - abs(gx10) - abs(gy10) - abs(gz10);
        vec4 sw10 = step(gw10, vec4(0.0));
        gx10 -= sw10 * (step(0.0, gx10) - 0.5);
        gy10 -= sw10 * (step(0.0, gy10) - 0.5);

        vec4 gx11 = ixy11 / 7.0;
        vec4 gy11 = floor(gx11) / 7.0;
        vec4 gz11 = floor(gy11) / 6.0;
        gx11 = fract(gx11) - 0.5;
        gy11 = fract(gy11) - 0.5;
        gz11 = fract(gz11) - 0.5;
        vec4 gw11 = vec4(0.75) - abs(gx11) - abs(gy11) - abs(gz11);
        vec4 sw11 = step(gw11, vec4(0.0));
        gx11 -= sw11 * (step(0.0, gx11) - 0.5);
        gy11 -= sw11 * (step(0.0, gy11) - 0.5);

        vec4 g0000 = vec4(gx00.x, gy00.x, gz00.x, gw00.x);
        vec4 g1000 = vec4(gx00.y, gy00.y, gz00.y, gw00.y);
        vec4 g0100 = vec4(gx00.z, gy00.z, gz00.z, gw00.z);
        vec4 g1100 = vec4(gx00.w, gy00.w, gz00.w, gw00.w);
        vec4 g0010 = vec4(gx10.x, gy10.x, gz10.x, gw10.x);
        vec4 g1010 = vec4(gx10.y, gy10.y, gz10.y, gw10.y);
        vec4 g0110 = vec4(gx10.z, gy10.z, gz10.z, gw10.z);
        vec4 g1110 = vec4(gx10.w, gy10.w, gz10.w, gw10.w);
        vec4 g0001 = vec4(gx01.x, gy01.x, gz01.x, gw01.x);
        vec4 g1001 = vec4(gx01.y, gy01.y, gz01.y, gw01.y);
        vec4 g0101 = vec4(gx01.z, gy01.z, gz01.z, gw01.z);
        vec4 g1101 = vec4(gx01.w, gy01.w, gz01.w, gw01.w);
        vec4 g0011 = vec4(gx11.x, gy11.x, gz11.x, gw11.x);
        vec4 g1011 = vec4(gx11.y, gy11.y, gz11.y, gw11.y);
        vec4 g0111 = vec4(gx11.z, gy11.z, gz11.z, gw11.z);
        vec4 g1111 = vec4(gx11.w, gy11.w, gz11.w, gw11.w);

        vec4 norm00 = taylorInvSqrt(vec4(dot(g0000, g0000), dot(g0100, g0100), dot(g1000, g1000), dot(g1100, g1100)));
        g0000 *= norm00.x; g0100 *= norm00.y; g1000 *= norm00.z; g1100 *= norm00.w;
        vec4 norm01 = taylorInvSqrt(vec4(dot(g0001, g0001), dot(g0101, g0101), dot(g1001, g1001), dot(g1101, g1101)));
        g0001 *= norm01.x; g0101 *= norm01.y; g1001 *= norm01.z; g1101 *= norm01.w;
        vec4 norm10 = taylorInvSqrt(vec4(dot(g0010, g0010), dot(g0110, g0110), dot(g1010, g1010), dot(g1110, g1110)));
        g0010 *= norm10.x; g0110 *= norm10.y; g1010 *= norm10.z; g1110 *= norm10.w;
        vec4 norm11 = taylorInvSqrt(vec4(dot(g0011, g0011), dot(g0111, g0111), dot(g1011, g1011), dot(g1111, g1111)));
        g0011 *= norm11.x; g0111 *= norm11.y; g1011 *= norm11.z; g1111 *= norm11.w;

        float n0000 = dot(g0000, Pf0);
        float n1000 = dot(g1000, vec4(Pf1.x, Pf0.yzw));
        float n0100 = dot(g0100, vec4(Pf0.x, Pf1.y, Pf0.zw));
        float n1100 = dot(g1100, vec4(Pf1.xy, Pf0.zw));
        float n0010 = dot(g0010, vec4(Pf0.xy, Pf1.z, Pf0.w));
        float n1010 = dot(g1010, vec4(Pf1.x, Pf0.y, Pf1.z, Pf0.w));
        float n0110 = dot(g0110, vec4(Pf0.x, Pf1.yz, Pf0.w));
        float n1110 = dot(g1110, vec4(Pf1.xyz, Pf0.w));
        float n0001 = dot(g0001, vec4(Pf0.xyz, Pf1.w));
        float n1001 = dot(g1001, vec4(Pf1.x, Pf0.yz, Pf1.w));
        float n0101 = dot(g0101, vec4(Pf0.x, Pf1.y, Pf0.z, Pf1.w));
        float n1101 = dot(g1101, vec4(Pf1.xy, Pf0.z, Pf1.w));
        float n0011 = dot(g0011, vec4(Pf0.xy, Pf1.zw));
        float n1011 = dot(g1011, vec4(Pf1.x, Pf0.y, Pf1.zw));
        float n0111 = dot(g0111, vec4(Pf0.x, Pf1.yzw));
        float n1111 = dot(g1111, Pf1);

        vec4 fade_xyzw = fade(Pf0);
        vec4 n_0w = mix(vec4(n0000, n1000, n0100, n1100), vec4(n0001, n1001, n0101, n1101), fade_xyzw.w);
        vec4 n_1w = mix(vec4(n0010, n1010, n0110, n1110), vec4(n0011, n1011, n0111, n1111), fade_xyzw.w);
        vec4 n_zw = mix(n_0w, n_1w, fade_xyzw.z);
        vec2 n_yzw = mix(n_zw.xy, n_zw.zw, fade_xyzw.y);
        float n_xyzw = mix(n_yzw.x, n_yzw.y, fade_xyzw.x);
        return 2.2 * n_xyzw;
      }

      float parabola(float x, float k) { return pow(4.0 * x * (1.0 - x), k); }

      void main() {
        vec2 uv = vUv;
        float coord = mix(1.0 - uv.y, 1.0 - abs(uv.y - 0.5) * 2.0, uSplit);
        float final = 0.0;

        if (uProgress >= 1.0) {
          final = 1.0;
        } else if (uProgress > 0.0) {
          float dt = parabola(uProgress, 1.0);
          float w = max(uWidth * dt, 0.0001);
          float realnoise = 0.5 * (cnoise(vec4(uv.x * uScaleX, uv.y * uScaleY, 0.0, 0.0)) + 1.0);
          float maskvalue = smoothstep(1.0 - w, 1.0, coord + mix(-w / 2.0, 1.0 - w / 2.0, uProgress));
          float mask = maskvalue + maskvalue * realnoise;
          final = smoothstep(1.0, 1.01, mask);
        }

        float a = 1.0 - final;

        float seamMask = 0.0;
        if (uSeam > 0.0 && uProgress < 0.05) {
          float halfH = 1.0 / max(uResY, 1.0);
          float inY = step(abs(uv.y - 0.5), halfH);
          float inX = step(abs(uv.x - 0.5) * 2.0, uSeam);
          float seamFade = 1.0 - smoothstep(0.0, 0.05, uProgress);
          seamMask = inY * inX * seamFade;
        }

        vec3 col = mix(uColor, uSeamColor, seamMask);
        gl_FragColor = vec4(col * a, a);
      }
    `;

    const createSplitShader = () => {
      if (!splitCanvas) return null;
      const opts = { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false };
      const gl = splitCanvas.getContext('webgl2', opts) || splitCanvas.getContext('webgl', opts);
      if (!gl) {
        console.warn('Preloader: WebGL non disponibile');
        return null;
      }

      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
          console.error('Preloader shader error:', gl.getShaderInfoLog(sh));
          gl.deleteShader(sh);
          return null;
        }
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return null;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('Preloader program error:', gl.getProgramInfoLog(prog));
        return null;
      }

      gl.useProgram(prog);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      const loc = (name) => gl.getUniformLocation(prog, name);
      const uProgress = loc('uProgress');
      const uSeam = loc('uSeam');
      const uResY = loc('uResY');
      const uScaleX = loc('uScaleX');
      const uScaleY = loc('uScaleY');

      gl.uniform1f(loc('uWidth'), 0.5);
      gl.uniform1f(loc('uSplit'), 1.0);
      gl.uniform3f(loc('uColor'), SPLIT_RGB[0], SPLIT_RGB[1], SPLIT_RGB[2]);
      gl.uniform3f(loc('uSeamColor'), SEAM_RGB[0], SEAM_RGB[1], SEAM_RGB[2]);
      gl.clearColor(0, 0, 0, 0);

      return {
        size() {
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          splitCanvas.width = Math.floor(vw * dpr);
          splitCanvas.height = Math.floor(vh * dpr);
          gl.viewport(0, 0, splitCanvas.width, splitCanvas.height);
          gl.uniform1f(uResY, vh);
          gl.uniform1f(uScaleX, vw / NOISE_SCALE_X_UNIT);
          gl.uniform1f(uScaleY, vh / NOISE_SCALE_Y_UNIT);
        },
        render(progress, seam) {
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.uniform1f(uProgress, progress);
          gl.uniform1f(uSeam, seam);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        },
        dispose() {
          gl.deleteBuffer(buf);
          gl.deleteProgram(prog);
          gl.deleteShader(vs);
          gl.deleteShader(fs);
          const lose = gl.getExtension('WEBGL_lose_context');
          if (lose) lose.loseContext();
        }
      };
    };

    const tl = gsap.timeline({
      onComplete: cleanup
    });

    const safetyTimeout = window.setTimeout(cleanup, 7000);
    tl.eventCallback('onComplete', () => {
      window.clearTimeout(safetyTimeout);
      cleanup();
    });

    tl
      .to(state, {
        p: 0.20,
        duration: 0.38,
        ease: 'power1.inOut',
        onUpdate: () => applyRise(state.p),
      }, 0.50)
      .to(state, {
        p: 0.65,
        duration: 0.46,
        ease: 'power1.inOut',
        onUpdate: () => applyRise(state.p),
      }, 0.98)
      .to(state, {
        p: 1,
        duration: 0.44,
        ease: 'power1.inOut',
        onUpdate: () => applyRise(state.p),
      }, 1.56)
      .to(textMask, { clipPath: 'inset(0% 0px 0px 0px)', duration: 1.5, ease: 'power1.inOut' }, 0.5)
      .to(progress, {
        value: 100,
        duration: 1.5,
        ease: 'linear',
        onUpdate: () => {
          const value = Math.round(progress.value);
          const label = `${value}%`;
          if (percent) percent.textContent = label;
          if (revealPercent) revealPercent.textContent = label;
        },
      }, 0.5);

    const splitState = { seam: 0, progress: 0 };

    tl.to('.preloader-copy', { opacity: 0, duration: 0.16, ease: 'power2.in' }, 2.02);

    tl.add(() => {
      splitShader = createSplitShader();
      if (!splitShader) {
        cleanup();
        return;
      }
      splitShader.size();
      splitShader.render(0, 0);
      splitCanvas.style.display = 'block';
      splitCanvas.style.opacity = '1';
      if (loader) loader.style.display = 'none';
      waveLoop.kill();

      onSplitResize = () => {
        if (!splitShader) return;
        splitShader.size();
        splitShader.render(splitState.progress, splitState.seam);
      };
      window.addEventListener('resize', onSplitResize);
    }, 2.20);

    tl.to(splitState, {
      seam: 1,
      duration: 0.18,
      ease: 'power2.out',
      onUpdate: () => splitShader && splitShader.render(0, splitState.seam)
    }, 2.22);

    tl.to(splitState, {
      progress: 1,
      duration: 1.50,
      ease: 'power2.inOut',
      onUpdate: () => {
        if (!splitShader) return;
        splitShader.render(splitState.progress, 1);
        if (!siteRevealStarted && splitState.progress >= 0.60) {
          siteRevealStarted = true;
          if (onStartSiteReveal) onStartSiteReveal();
        }
        if (!headerRevealStarted && splitState.progress >= 0.88) {
          headerRevealStarted = true;
          if (onStartHeaderReveal) onStartHeaderReveal();
        }
      }
    }, 2.40);
  }

  let headerRevealTimeline = null;
  function initHeaderReveal(options = {}) {
    const autoPlay = options.autoPlay !== false;
    if (prefersReducedMotion || typeof gsap === 'undefined') return;
    if (headerRevealTimeline) {
      if (autoPlay) headerRevealTimeline.play();
      return;
    }

    const brandName = document.querySelector('.brand-name');
    const brandLink = document.querySelector('.brand-link');
    const subTitle = document.querySelector('.brand-role');
    const pill = document.querySelector('.status-pill');
    const button = document.querySelector('.nav-cta');

    if (!brandName || !subTitle || !pill || !button) return;

    brandName.setAttribute('aria-label', 'MIJAEL MUNARRIZ');
    brandName.replaceChildren();

    Array.from('MIJAEL MUNARRIZ').forEach((character) => {
      if (character === ' ') {
        const space = document.createElement('span');
        space.className = 'header-char-space';
        space.innerHTML = '&nbsp;';
        space.setAttribute('aria-hidden', 'true');
        brandName.appendChild(space);
        return;
      }

      const letter = document.createElement('span');
      letter.className = 'header-char';
      letter.setAttribute('aria-hidden', 'true');
      letter.textContent = character;
      brandName.appendChild(letter);
    });

    const letters = Array.from(brandName.querySelectorAll('.header-char'));
    gsap.set(letters, { yPercent: 130, rotate: -9, visibility: 'hidden' });
    gsap.set([subTitle, pill, button], { yPercent: 125, opacity: 0, visibility: 'hidden' });

    headerRevealTimeline = gsap.timeline({
      paused: !autoPlay,
      delay: 0.08,
      onComplete: () => {
        gsap.set([...letters, subTitle, pill, button], {
          clearProps: 'transform,willChange,visibility',
        });
        gsap.set(['.header-pill-mask', '.header-name-mask', '.header-sub-mask'], {
          overflow: 'visible',
        });
      },
    });

    headerRevealTimeline.to(letters, {
      visibility: 'visible',
      yPercent: 0,
      rotate: 0,
      duration: 0.95,
      ease: 'expo.out',
      stagger: 0.04,
    }, 0);

    headerRevealTimeline.to(subTitle, {
      visibility: 'visible',
      yPercent: 0,
      opacity: 1,
      duration: 0.65,
      ease: 'power3.out',
    }, 0.36);

    headerRevealTimeline.to(pill, {
      visibility: 'visible',
      yPercent: 0,
      opacity: 1,
      duration: 0.68,
      ease: 'power3.out',
    }, 0.42);

    headerRevealTimeline.to(button, {
      visibility: 'visible',
      yPercent: 0,
      opacity: 1,
      duration: 0.68,
      ease: 'power3.out',
    }, 0.50);

    return headerRevealTimeline;
  }

  // 2. Smooth Scroll Setup with Lenis
  let lenis = null;
  if (!prefersReducedMotion && typeof Lenis !== 'undefined') {
    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: 'vertical',
      smoothWheel: true,
      touchMultiplier: 1.5,
    });

    if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
      });
      gsap.ticker.lagSmoothing(0);
    } else {
      function raf(time) {
        lenis.raf(time);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    }
  }

  // 3. Unified One-Time Site Reveal
  let hasSiteRevealed = false;
  let siteRevealTimeline = null;
  function initSiteReveal({ autoPlay = true } = {}) {
    if (prefersReducedMotion || typeof gsap === 'undefined') return;
    if (hasSiteRevealed) {
      if (autoPlay && siteRevealTimeline) siteRevealTimeline.play();
      return siteRevealTimeline;
    }
    hasSiteRevealed = true;

    const shapeSection = document.querySelector('.organic-shape-section');
    const shapeTitle = shapeSection ? shapeSection.querySelector('.organic-shape-title .kinetic-item') : null;
    const shapeIndices = shapeSection ? Array.from(shapeSection.querySelectorAll('.organic-shape-index .kinetic-item')) : [];
    const shapeTitles = shapeSection ? Array.from(shapeSection.querySelectorAll('.organic-shape-column-title .kinetic-item')) : [];
    const shapeParagraphs = shapeSection ? Array.from(shapeSection.querySelectorAll('.organic-shape-column .fade-rise-item')) : [];
    const shapeFinalLines = shapeSection ? Array.from(shapeSection.querySelectorAll('.organic-shape-tagline .fade-rise-item')) : [];
    const shapeChevron = shapeSection ? shapeSection.querySelector('.tagline-chevron-down.fade-rise-item') : null;

    const projectIndex = document.querySelector('#editorialIndex');
    const projectTitle = document.querySelector('#editorialTitle');
    const projectDesc = document.querySelector('#editorialDesc');
    const projectLinkItem = document.querySelector('#editorialLink .kinetic-item');
    const projectCards = Array.from(document.querySelectorAll('.accordion-card.fade-rise-item'));
    const footerKinetic = Array.from(document.querySelectorAll('.page-footer .kinetic-item'));
    const footerFade = Array.from(document.querySelectorAll('.page-footer .fade-rise-item'));

    const kineticTitles = [
      shapeTitle,
      ...shapeIndices,
      ...shapeTitles,
      projectIndex,
      projectTitle,
      projectLinkItem,
      ...footerKinetic,
    ].filter(Boolean);
    const fadeItems = [
      ...shapeParagraphs,
      ...shapeFinalLines,
      shapeChevron,
      projectDesc,
      ...projectCards,
      ...footerFade,
    ].filter(Boolean);

    const shapeKinetic = [shapeTitle, ...shapeIndices, ...shapeTitles].filter(Boolean);
    gsap.set(shapeKinetic, shapeTitle
      ? { yPercent: 145, rotate: 4, visibility: 'hidden' }
      : {});
    gsap.set([...shapeIndices, ...shapeTitles], { yPercent: 135, rotate: 3.5, visibility: 'hidden' });
    if (shapeTitle) gsap.set(shapeTitle, { yPercent: 145, rotate: 4, visibility: 'hidden' });

    gsap.set([projectIndex, projectTitle, projectLinkItem].filter(Boolean), {
      yPercent: 135,
      rotate: 3.5,
      visibility: 'hidden',
    });
    gsap.set([projectDesc, ...shapeParagraphs, ...shapeFinalLines, ...(shapeChevron ? [shapeChevron] : []), ...footerFade].filter(Boolean), {
      opacity: 0,
      y: 18,
    });
    gsap.set(projectCards, { opacity: 0, y: 22 });
    gsap.set(footerKinetic, { yPercent: 135, rotate: 3.5, visibility: 'hidden' });

    const tl = gsap.timeline({
      paused: !autoPlay,
      onComplete: () => {
        gsap.set([...kineticTitles, ...fadeItems].filter(Boolean), {
          clearProps: 'transform,willChange,visibility',
        });
        gsap.set(projectCards, {
          clearProps: 'opacity,transform,willChange,visibility',
        });
      },
    });
    siteRevealTimeline = tl;

    if (shapeTitle) {
      tl.to(shapeTitle, {
        visibility: 'visible', yPercent: 0, rotate: 0,
        duration: 0.78, ease: 'power3.out',
      }, 0);
    }

    if (shapeSection) {
      const columns = Array.from(shapeSection.querySelectorAll('.organic-shape-column'));
      columns.forEach((column, index) => {
        const columnStart = 0.18 + index * 0.11;
        const indexItem = column.querySelector('.organic-shape-index .kinetic-item');
        const titleItem = column.querySelector('.organic-shape-column-title .kinetic-item');
        const paragraphs = Array.from(column.querySelectorAll('.fade-rise-item'));
        if (indexItem) tl.to(indexItem, { visibility: 'visible', yPercent: 0, rotate: 0, duration: 0.60, ease: 'power3.out' }, columnStart);
        if (titleItem) tl.to(titleItem, { visibility: 'visible', yPercent: 0, rotate: 0, duration: 0.68, ease: 'power3.out' }, columnStart + 0.05);
        paragraphs.forEach((paragraph, paragraphIndex) => {
          tl.to(paragraph, { opacity: 1, y: 0, duration: 0.65, ease: 'power2.out' }, columnStart + 0.17 + paragraphIndex * 0.08);
        });
      });

      if (shapeFinalLines.length) {
        tl.to(shapeFinalLines, { opacity: 1, y: 0, duration: 0.58, stagger: 0.08, ease: 'power2.out' }, 0.68);
      }
      if (shapeChevron) {
        tl.to(shapeChevron, { opacity: 1, y: 0, duration: 0.58, ease: 'power2.out' }, 0.84);
      }
    }

    if (projectIndex) tl.to(projectIndex, { visibility: 'visible', yPercent: 0, rotate: 0, duration: 0.58, ease: 'power3.out' }, 0.56);
    if (projectTitle) tl.to(projectTitle, { visibility: 'visible', yPercent: 0, rotate: 0, duration: 0.72, ease: 'power3.out' }, 0.61);
    if (projectDesc) tl.to(projectDesc, { opacity: 1, y: 0, duration: 0.62, ease: 'power2.out' }, 0.71);
    if (projectLinkItem) tl.to(projectLinkItem, { visibility: 'visible', yPercent: 0, rotate: 0, duration: 0.58, ease: 'power3.out' }, 0.67);

    if (projectCards.length) {
      tl.to(projectCards, { opacity: 1, y: 0, duration: 0.65, stagger: 0.06, ease: 'power2.out' }, 0.76);
    }

    if (footerKinetic.length) {
      tl.to(footerKinetic, { visibility: 'visible', yPercent: 0, rotate: 0, duration: 0.68, stagger: 0.06, ease: 'power3.out' }, 0.92);
    }
    if (footerFade.length) {
      tl.to(footerFade, { opacity: 1, y: 0, duration: 0.60, stagger: 0.05, ease: 'power2.out' }, 0.92);
    }

    return tl;
  }

  // Smooth Anchor Scrolling with Lenis
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', function (e) {
      const targetId = this.getAttribute('href');
      if (targetId && targetId !== '#') {
        const targetElement = document.querySelector(targetId);
        if (targetElement) {
          e.preventDefault();
          if (lenis) {
            lenis.scrollTo(targetElement, { offset: -60, duration: 1.2 });
          } else {
            targetElement.scrollIntoView({ behavior: 'smooth' });
          }
        }
      }
    });
  });

  // 3. GSAP Animations & ScrollTriggers
  if (!prefersReducedMotion && typeof gsap !== 'undefined') {
    if (typeof ScrollTrigger !== 'undefined') {
      gsap.registerPlugin(ScrollTrigger);
    }

    // Project Cards Reveal & Image Parallax
    if (typeof ScrollTrigger !== 'undefined') {
      const projectCards = document.querySelectorAll('.project-card');
      projectCards.forEach((card) => {
        gsap.from(card, {
          scrollTrigger: {
            trigger: card,
            start: 'top 88%',
            toggleActions: 'play none none none',
          },
          y: 40,
          opacity: 0,
          duration: 0.9,
          ease: 'power3.out',
        });

        const mediaInner = card.querySelector('.project-media-inner');
        if (mediaInner) {
          gsap.fromTo(
            mediaInner,
            { yPercent: -4, scale: 1.08 },
            {
              yPercent: 4,
              scale: 1.0,
              ease: 'none',
              scrollTrigger: {
                trigger: card,
                start: 'top bottom',
                end: 'bottom top',
                scrub: 1.2,
              },
            }
          );
        }
      });

      const sectionHeadings = document.querySelectorAll('.section-title, .about-title, .footer-cta-title');
      sectionHeadings.forEach((heading) => {
        gsap.from(heading, {
          scrollTrigger: {
            trigger: heading,
            start: 'top 90%',
          },
          y: 35,
          opacity: 0,
          duration: 0.85,
          ease: 'power3.out',
        });
      });
    }
  }
  // 4. Infinite Accordion Slider for Selected Works
  const accordionWrap = document.querySelector('#accordionSliderWrap');
  const accordionTrack = document.querySelector('#accordionTrack');

  if (accordionWrap && accordionTrack && typeof gsap !== 'undefined') {
    const originalCards = Array.from(accordionTrack.querySelectorAll('.accordion-card'));
    const cardCount = originalCards.length;

    const prependFragment = document.createDocumentFragment();
    originalCards.forEach((card) => {
      const clone = card.cloneNode(true);
      clone.removeAttribute('style');
      clone.removeAttribute('aria-hidden');
      clone.classList.remove('is-active');
      clone.setAttribute('aria-hidden', 'true');
      prependFragment.appendChild(clone);
    });
    accordionTrack.insertBefore(prependFragment, accordionTrack.firstChild);

    const appendFragment = document.createDocumentFragment();
    originalCards.forEach((card) => {
      const clone = card.cloneNode(true);
      clone.removeAttribute('style');
      clone.removeAttribute('aria-hidden');
      clone.classList.remove('is-active');
      clone.setAttribute('aria-hidden', 'true');
      appendFragment.appendChild(clone);
    });
    accordionTrack.appendChild(appendFragment);

    const allCards = Array.from(accordionTrack.querySelectorAll('.accordion-card'));
    let activePosition = cardCount;
    let currentIndex = cardCount;
    let isAnimating = false;
    let currentTimeline = null;
    let wheelLocked = false;
    let gap = 5;

    const indexEl = document.querySelector('#editorialIndex');
    const titleEl = document.querySelector('#editorialTitle');
    const descEl = document.querySelector('#editorialDesc');
    const linkEl = document.querySelector('#editorialLink');
    function getRealIndex(position) {
      return ((position - cardCount) % cardCount + cardCount) % cardCount;
    }

    function getWidths() {
      const viewportW = accordionWrap.clientWidth;
      if (window.innerWidth <= 640) return { activeW: viewportW * 0.76, inactiveW: viewportW * 0.22 };
      if (window.innerWidth <= 1024) return { activeW: viewportW * 0.72, inactiveW: viewportW * 0.24 };
      return { activeW: viewportW * 0.34, inactiveW: viewportW * 0.13 };
    }

    function getTargetX(index) {
      const { activeW, inactiveW } = getWidths();
      const viewportW = accordionWrap.clientWidth;
      return (viewportW - activeW) / 2 - index * (inactiveW + gap);
    }

    function setInstantLayout(position = currentIndex) {
      const { activeW, inactiveW } = getWidths();
      allCards.forEach((card, index) => {
        card.classList.toggle('is-active', index === position);
        card.setAttribute('aria-hidden', (index < cardCount || index >= cardCount * 2) ? 'true' : 'false');
        gsap.set(card, { width: index === position ? activeW : inactiveW });
      });
      gsap.set(accordionTrack, { x: getTargetX(position) });
    }

    function normalizeIndex() {
      if (currentIndex >= cardCount * 2) {
        currentIndex -= cardCount;
      } else if (currentIndex < cardCount) {
        currentIndex += cardCount;
      }

      activePosition = currentIndex;
      setInstantLayout(currentIndex);
      void accordionTrack.offsetWidth;
    }

    function updateEditorial(position, animate = true) {
      const realIndex = getRealIndex(position);
      const card = allCards[position];
      if (!card) return;

      allCards.forEach((item) => item.classList.remove('is-active'));
      card.classList.add('is-active');

      if (!animate || prefersReducedMotion) {
        if (indexEl) indexEl.textContent = `(${card.dataset.projectId})`;
        if (titleEl) {
          titleEl.textContent = card.dataset.title;
          titleEl.style.color = card.dataset.projectAccent || '';
        }
        if (descEl) descEl.textContent = card.dataset.desc;
        if (linkEl) linkEl.href = card.dataset.link || '#contatto';
        return;
      }

      if (indexEl) {
        gsap.fromTo(indexEl, { opacity: 0 }, {
          opacity: 1,
          duration: 0.3,
          ease: 'power3.out',
        });
        indexEl.textContent = `(${card.dataset.projectId})`;
      }

      if (titleEl) {
        titleEl.textContent = card.dataset.title;
        titleEl.style.color = card.dataset.projectAccent || '';
      }

      if (descEl) {
        descEl.textContent = card.dataset.desc;
      }

      if (linkEl) linkEl.href = card.dataset.link || '#contatto';
      void realIndex;
    }

    function animateTo(position, options = {}) {
      if (isAnimating) return;

      const previousIndex = currentIndex;
      isAnimating = true;
      activePosition = position;
      currentIndex = position;
      updateEditorial(position, true);

      const { activeW, inactiveW } = getWidths();
      const prevCard = allCards[previousIndex];
      const nextCard = allCards[position];

      accordionWrap.classList.add('is-scrolling');

      currentTimeline = gsap.timeline({
        onComplete: () => {
          isAnimating = false;
          accordionWrap.classList.remove('is-scrolling');
          currentTimeline = null;
          normalizeIndex();
        },
      });

      currentTimeline.to(accordionTrack, {
        x: getTargetX(position),
        duration: prefersReducedMotion ? 0.01 : 0.52,
        ease: 'power3.out',
      }, 0);

      if (prevCard) {
        currentTimeline.to(prevCard, {
          width: inactiveW,
          duration: prefersReducedMotion ? 0.01 : 0.52,
          ease: 'power3.out',
        }, 0);
      }

      if (nextCard) {
        currentTimeline.to(nextCard, {
          width: activeW,
          duration: prefersReducedMotion ? 0.01 : 0.52,
          ease: 'power3.out',
        }, 0);
      }


      void options;
    }

    function go(direction) {
      animateTo(currentIndex + direction, { wrap: true });
    }

    allCards.forEach((card, index) => {
      card.addEventListener('click', () => {
        if (isAnimating) return;
        if (index === activePosition) return;

        if (index < cardCount) {
          const realIndex = getRealIndex(index);
          animateTo(cardCount + realIndex, { wrap: false });
          return;
        }
        if (index >= cardCount * 2) {
          const realIndex = getRealIndex(index);
          animateTo(cardCount + realIndex, { wrap: false });
          return;
        }

        animateTo(index, { wrap: false });
      });
    });

    window.addEventListener('wheel', (event) => {
      if (window.innerWidth < 1024) return;

      const isAtBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 10;
      if (!isAtBottom || event.deltaY <= 10) return;

      event.preventDefault();
      event.stopPropagation();
      if (wheelLocked) return;
      wheelLocked = true;
      go(1);
      window.setTimeout(() => { wheelLocked = false; }, 480);
    }, { passive: false, capture: true });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
    });

    let pointerStartX = null;
    accordionWrap.addEventListener('pointerdown', (event) => {
      pointerStartX = event.clientX;
      accordionWrap.classList.add('is-dragging');
      accordionWrap.setPointerCapture(event.pointerId);
    });
    accordionWrap.addEventListener('pointerup', (event) => {
      if (pointerStartX === null) return;
      const distance = event.clientX - pointerStartX;
      pointerStartX = null;
      accordionWrap.classList.remove('is-dragging');
      if (Math.abs(distance) > 45) go(distance < 0 ? 1 : -1);
    });
    accordionWrap.addEventListener('pointercancel', () => {
      pointerStartX = null;
      accordionWrap.classList.remove('is-dragging');
    });

    const trackStyle = getComputedStyle(accordionTrack);
    gap = parseFloat(trackStyle.columnGap || trackStyle.gap) || 5;

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (currentTimeline) {
          currentTimeline.progress(1).kill();
          currentTimeline = null;
        }
        isAnimating = false;
        accordionWrap.classList.remove('is-scrolling');
        const resizedStyle = getComputedStyle(accordionTrack);
        gap = parseFloat(resizedStyle.columnGap || resizedStyle.gap) || 5;
        setInstantLayout(currentIndex);
      }, 120);
    });

    setInstantLayout(activePosition);
    updateEditorial(activePosition, false);
    initSiteReveal({ autoPlay: false });
  }

  const headerTl = initHeaderReveal({ autoPlay: false });
  const siteTl = initSiteReveal({ autoPlay: false });
  initPreloader({
    onStartSiteReveal: () => siteTl?.play(0),
    onStartHeaderReveal: () => headerTl?.play(0),
  });

  // 5. Custom Signature Cursor (Only for non-touch devices with fine pointers)
  const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const cursor = document.querySelector('.custom-cursor');
  const cursorText = document.querySelector('.cursor-text');

  if (isFinePointer && cursor && !prefersReducedMotion) {
    let mouseX = -100;
    let mouseY = -100;

    window.addEventListener('mousemove', (e) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      if (!cursor.classList.contains('active')) {
        cursor.classList.add('active');
      }
      gsap.to(cursor, {
        x: mouseX,
        y: mouseY,
        duration: 0.18,
        ease: 'power2.out',
      });
    });

    const projectFrames = document.querySelectorAll('.project-frame');
    projectFrames.forEach((frame) => {
      frame.addEventListener('mouseenter', () => {
        cursor.classList.add('cursor-expand');
        if (cursorText) {
          cursorText.textContent = frame.getAttribute('data-cursor') || 'Esplora';
        }
      });
      frame.addEventListener('mouseleave', () => {
        cursor.classList.remove('cursor-expand');
      });
    });

    document.addEventListener('mouseleave', () => {
      cursor.classList.remove('active');
    });
  }

  // 5. One-Click Email Copy with Toast Notification
  const copyBtn = document.querySelector('.email-copy-btn');
  const emailTextEl = document.querySelector('.email-address');
  const toastNotice = document.querySelector('.toast-notice');

  if (copyBtn && emailTextEl && toastNotice) {
    copyBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      const emailToCopy = emailTextEl.textContent.trim();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(emailToCopy);
        } else {
          throw new Error('Fallback required');
        }
      } catch (err) {
        const tempInput = document.createElement('input');
        tempInput.value = emailToCopy;
        document.body.appendChild(tempInput);
        tempInput.select();
        document.execCommand('copy');
        document.body.removeChild(tempInput);
      }
      toastNotice.classList.add('show');
      copyBtn.textContent = 'Copiata!';
      setTimeout(() => {
        toastNotice.classList.remove('show');
        copyBtn.textContent = 'Copia';
      }, 2400);
    });
  }
});

