/* CrateMule coming-soon globe: self-hosted WebGL 3D Earth with a 2D canvas fallback. */
(function () {
  'use strict';

  var canvas = document.getElementById('cm-globe');
  if (!canvas) return;

  var TEXTURE = 'assets/earth.jpg';
  var TILT = 23.4 * Math.PI / 180;
  var R = 0.80; /* globe radius as a fraction of half the canvas side */
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var PERIOD = 64; /* seconds per full rotation */
  var START_ANGLE = 2.35;

  var raf = 0, t0 = performance.now(), draw = function () {};
  var img = new Image();
  img.decoding = 'async';

  function angleAt(now) {
    if (reduce) return START_ANGLE;
    return START_ANGLE + ((now - t0) / 1000) * (2 * Math.PI / PERIOD);
  }

  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var rect = canvas.getBoundingClientRect();
    var side = Math.max(1, Math.round(Math.min(rect.width, rect.height) * dpr));
    if (canvas.width !== side || canvas.height !== side) {
      canvas.width = side;
      canvas.height = side;
      return true;
    }
    return false;
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    draw(angleAt(now));
  }

  function onResize() {
    size();
    draw(angleAt(performance.now()));
  }

  function begin() {
    size();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (window.ResizeObserver) {
      try { new ResizeObserver(onResize).observe(canvas); } catch (e) {}
    }
    draw(angleAt(performance.now()));
    if (!reduce) raf = requestAnimationFrame(loop);
  }

  /* ---------- 2D canvas fallback ---------- */
  function start2D() {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var tw = 0, th = 0, tex = null;
    try {
      tw = img.naturalWidth || 0; th = img.naturalHeight || 0;
      if (tw && th) {
        var tc = document.createElement('canvas');
        tc.width = tw; tc.height = th;
        var tctx = tc.getContext('2d', { willReadFrequently: true });
        tctx.drawImage(img, 0, 0);
        tex = tctx.getImageData(0, 0, tw, th).data;
      }
    } catch (e) { tex = null; }

    var buf = null, bctx = null, bw = 0, stars = null;
    var ct = Math.cos(TILT), st = Math.sin(TILT);
    var L = [-0.55, 0.35, 0.76];

    draw = function (ang) {
      size();
      var W = canvas.width;
      var scale = Math.min(1, 460 / W);
      var nw = Math.max(1, Math.round(W * scale));
      if (!buf || bw !== nw) {
        buf = document.createElement('canvas');
        buf.width = bw = nw; buf.height = nw;
        bctx = buf.getContext('2d');
        stars = bctx.createImageData(bw, bw);
        var seed = 12345;
        var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        var d = stars.data;
        for (var i = 0; i < d.length; i += 4) { d[i] = 7; d[i + 1] = 8; d[i + 2] = 10; d[i + 3] = 255; }
        var n = Math.round(bw * bw / 1600);
        for (var k = 0; k < n; k++) {
          var j = (Math.floor(rnd() * bw) * bw + Math.floor(rnd() * bw)) * 4;
          var v = 80 + Math.floor(rnd() * 140);
          d[j] = v; d[j + 1] = v; d[j + 2] = Math.min(255, v + 18);
        }
      }
      var out = bctx.createImageData(bw, bw);
      out.data.set(stars.data);
      var o = out.data, c = bw / 2, rad = bw * 0.5 * R;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var x0 = Math.max(0, Math.floor(c - rad * 1.14)), x1 = Math.min(bw - 1, Math.ceil(c + rad * 1.14));
      for (var y = x0; y <= x1; y++) {
        for (var x = x0; x <= x1; x++) {
          var px = (x + 0.5 - c) / rad, py = (c - y - 0.5) / rad;
          var r2 = px * px + py * py, idx = (y * bw + x) * 4;
          if (r2 >= 1) {
            var dist = Math.sqrt(r2) - 1;
            if (dist < 0.13) {
              var g = Math.exp(-dist * 34) * (px * L[0] + py * L[1] > -0.3 ? 1 : 0.4);
              o[idx] = Math.min(255, o[idx] + 46 * g);
              o[idx + 1] = Math.min(255, o[idx + 1] + 104 * g);
              o[idx + 2] = Math.min(255, o[idx + 2] + 200 * g);
            }
            continue;
          }
          var pz = Math.sqrt(1 - r2);
          var nx = px * ct - py * st, ny = px * st + py * ct;
          var sx = nx * ca + pz * sa, sz = -nx * sa + pz * ca;
          var cr = 20, cg = 60, cb = 140;
          if (tex) {
            var u = (Math.atan2(sx, sz) / (2 * Math.PI) + 0.5) * tw;
            var v2 = (0.5 - Math.asin(Math.max(-1, Math.min(1, ny))) / Math.PI) * th;
            var tx = Math.min(tw - 1, Math.floor(u)), ty = Math.min(th - 1, Math.floor(v2)), jj = (ty * tw + tx) * 4;
            cr = tex[jj]; cg = tex[jj + 1]; cb = tex[jj + 2];
          }
          var nl = nx * L[0] + ny * L[1] + pz * L[2];
          var day = Math.max(0, Math.min(1, (nl + 0.12) / 0.3));
          var lit = 0.07 + 0.93 * day * day * (3 - 2 * day);
          var rim = Math.pow(1 - pz, 3) * (0.25 + 0.75 * day);
          o[idx] = Math.min(255, cr * lit + 56 * rim);
          o[idx + 1] = Math.min(255, cg * lit + 122 * rim);
          o[idx + 2] = Math.min(255, cb * lit + 220 * rim);
        }
      }
      bctx.putImageData(out, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(buf, 0, 0, W, W);
    };
    begin();
  }

  /* ---------- WebGL renderer ---------- */
  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
  var FS = [
    'precision highp float;',
    'uniform vec2 uRes;uniform float uAng;uniform float uTilt;uniform float uR;uniform sampler2D uTex;uniform float uHasTex;',
    'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'void main(){',
    ' vec2 fc=gl_FragCoord.xy;float m=min(uRes.x,uRes.y);',
    ' vec2 p=(fc-0.5*uRes)/(0.5*m);',
    ' vec3 col=vec3(0.027,0.031,0.039);',
    ' float cell=1.0+uRes.y/900.0;',
    ' float hs=hash(floor(fc/cell));',
    ' if(hs>0.9972){float b=(hs-0.9972)/0.0028;col+=vec3(0.72,0.76,0.84)*(0.18+0.6*b*b);}',
    ' float r=length(p);float R=uR;',
    ' vec3 L=normalize(vec3(-0.55,0.35,0.76));',
    ' float glowSide=smoothstep(-0.35,0.45,dot(normalize(p+1e-5),L.xy));',
    ' if(r<R+0.002){',
    '  vec2 q=p/R;float z=sqrt(max(0.0,1.0-dot(q,q)));vec3 n=vec3(q,z);',
    '  float ct=cos(uTilt),st=sin(uTilt);',
    '  vec3 t=vec3(n.x*ct-n.y*st,n.x*st+n.y*ct,n.z);',
    '  float ca=cos(uAng),sa=sin(uAng);',
    '  vec3 s=vec3(t.x*ca+t.z*sa,t.y,-t.x*sa+t.z*ca);',
    '  vec2 uv=vec2(atan(s.x,s.z)/6.2831853+0.5,0.5-asin(clamp(s.y,-1.0,1.0))/3.14159265);',
    '  vec3 tex=uHasTex>0.5?texture2D(uTex,uv).rgb:vec3(0.08,0.25,0.55);',
    '  float nl=dot(n,L);',
    '  float day=smoothstep(-0.12,0.18,nl);',
    '  vec3 c=tex*(0.06+0.94*day);',
    '  c+=vec3(0.012,0.014,0.02)*(1.0-day);',
    '  float ocean=smoothstep(0.0,0.10,tex.b-max(tex.r,tex.g))*smoothstep(0.55,0.2,tex.r+tex.g);',
    '  vec3 hv=normalize(L+vec3(0.0,0.0,1.0));',
    '  float spec=pow(max(dot(n,hv),0.0),70.0)*ocean*day;',
    '  c+=vec3(0.85,0.9,1.0)*spec*0.45;',
    '  float fres=pow(1.0-z,3.0);',
    '  c+=vec3(0.30,0.52,0.86)*fres*(0.18+0.82*day)*0.9;',
    '  float aa=1.5*2.0/m;',
    '  float inside=1.0-smoothstep(R-aa,R,r);',
    '  float glow=exp(-max(r-R,0.0)/0.024)*glowSide;',
    '  vec3 space=col+vec3(0.26,0.46,0.78)*glow*0.55*(r>=R-aa?1.0:0.0);',
    '  col=mix(space,c,inside);',
    ' } else {',
    '  float glow=exp(-(r-R)/0.024)*glowSide;',
    '  col+=vec3(0.26,0.46,0.78)*glow*0.55;',
    ' }',
    ' gl_FragColor=vec4(col,1.0);',
    '}'
  ].join('\n');

  var gl = null;
  try {
    var opts = { antialias: true, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: true };
    gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
  } catch (e) { gl = null; }

  function startGL() {
    function sh(type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    }
    var vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) { start2D(); return; }
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { start2D(); return; }
    gl.useProgram(prog);
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    var uRes = gl.getUniformLocation(prog, 'uRes');
    var uAng = gl.getUniformLocation(prog, 'uAng');
    gl.uniform1f(gl.getUniformLocation(prog, 'uTilt'), TILT);
    gl.uniform1f(gl.getUniformLocation(prog, 'uR'), R);

    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 60, 140, 255]));
    var hasTex = 0;
    if (img.naturalWidth) {
      try {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        hasTex = 1;
      } catch (e) { hasTex = 0; }
    }
    gl.uniform1f(gl.getUniformLocation(prog, 'uHasTex'), hasTex);

    draw = function (ang) {
      size();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uAng, ang);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    canvas.addEventListener('webglcontextlost', function (ev) { ev.preventDefault(); }, false);
    begin();
  }

  function go() { if (gl) startGL(); else start2D(); }
  img.onload = go;
  img.onerror = go;
  img.src = TEXTURE;
})();
