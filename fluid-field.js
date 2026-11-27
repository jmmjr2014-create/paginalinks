(() => {
  const canvas = document.querySelector('.fluid-field');
  const gl = canvas?.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return;

  const vertex = `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }
  `;
  // The simplex-noise field from the supplied background, drawn directly on this page.
  const fragment = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform float time;
    uniform vec2 resolution;
    uniform vec3 ink, deepBlue, sky, paleBlue;

    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

    float noise(vec2 v) {
      const vec4 c = vec4(0.2113248654, 0.3660254038, -0.5773502692, 0.0243902439);
      vec2 i = floor(v + dot(v, c.yy));
      vec2 p0 = v - i + dot(i, c.xx);
      vec2 p1 = p0.x > p0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 p12 = p0.xyxy + c.xxzz;
      p12.xy -= p1;
      i = mod289(i);
      vec3 p = permute(permute(i.y + vec3(0.0, p1.y, 1.0)) + i.x + vec3(0.0, p1.x, 1.0));
      vec3 m = max(0.5 - vec3(dot(p0,p0), dot(p12.xy,p12.xy), dot(p12.zw,p12.zw)), 0.0);
      m *= m;
      m *= m;
      vec3 x = 2.0 * fract(p * c.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 a = x - floor(x + 0.5);
      m *= 1.792842914 - 0.853734721 * (a * a + h * h);
      vec3 g;
      g.x = a.x * p0.x + h.x * p0.y;
      g.yz = a.yz * p12.xz + h.yz * p12.yw;
      return 130.0 * dot(m, g);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / resolution.xy;
      vec2 st = vec2(uv.x * clamp(resolution.x / resolution.y, 0.75, 2.4), uv.y) * 0.75;
      st += vec2(noise(st + time * 0.05), noise(st - time * 0.05)) * 0.30;
      float beam = smoothstep(0.10, 0.79, noise(vec2(st.x + st.y * 1.5 - time * 0.15, time * 0.02)));
      float edge = smoothstep(0.06, 0.53, abs(uv.x - 0.5));
      float haze = smoothstep(-0.15, 0.85, noise(st * 1.6 + time * 0.045));
      vec3 blue = mix(sky, paleBlue, haze * 0.4);
      vec3 base = mix(ink, deepBlue, 0.65 + uv.y * 0.27);
      gl_FragColor = vec4(base + blue * (beam * mix(0.15, 0.33, edge) + haze * 0.064), 1.0);
    }
  `;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
    return null;
  }

  const vertexShader = compile(gl.VERTEX_SHADER, vertex);
  const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment);
  if (!vertexShader || !fragmentShader) return;
  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);
  gl.deleteShader(vertexShader);
  gl.deleteShader(fragmentShader);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const palette = getComputedStyle(document.documentElement);
  for (const [name, token] of Object.entries({ ink: '--ink', deepBlue: '--ink-light', sky: '--blue-glow', paleBlue: '--blue' })) {
    const hex = Number.parseInt(palette.getPropertyValue(token).trim().slice(1), 16);
    gl.uniform3f(gl.getUniformLocation(program, name), (hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
  }

  const time = gl.getUniformLocation(program, 'time');
  const resolution = gl.getUniformLocation(program, 'resolution');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let frame = 0;
  let lastPaint = -Infinity;

  function paint(now) {
    frame = 0;
    if (document.hidden || gl.isContextLost()) return;
    if (now - lastPaint >= 33) {
      gl.uniform1f(time, motion.matches ? now * .00076 + 7 : 7);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      lastPaint = now;
      canvas.classList.add('is-rendered');
    }
    if (motion.matches) frame = requestAnimationFrame(paint);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    if (document.hidden || gl.isContextLost()) return;
    const limit = canvas.clientWidth <= 640 ? 620 : 1080;
    const scale = Math.min(1, limit / Math.max(canvas.clientWidth, canvas.clientHeight, 1));
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(resolution, canvas.width, canvas.height);
    lastPaint = -Infinity;
    frame = requestAnimationFrame(paint);
  }

  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    canvas.classList.remove('is-rendered');
  });
  window.addEventListener('resize', refresh);
  document.addEventListener('visibilitychange', refresh);
  motion.addEventListener('change', refresh);
  refresh();
})();
