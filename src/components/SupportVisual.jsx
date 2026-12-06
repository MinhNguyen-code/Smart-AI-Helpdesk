import { useEffect, useRef, useState } from 'react';

export default function SupportVisual() {
  const containerRef = useRef(null);
  const canvasHostRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const [tiltStyle, setTiltStyle] = useState({});
  const [enabled3d,setEnabled3d]=useState(false);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!enabled3d || !host || typeof window === 'undefined' || typeof window.WebGLRenderingContext === 'undefined') return;
    const reducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let disposed = false;
    let renderer;
    let observer;
    let frameId;
    let removeVisibility=()=>{};
    const geometries = [];
    const materials = [];

    import('three').then(THREE => {
      if (disposed || !host.isConnected) return;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      } catch {
        return;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 380 / 280, 0.1, 100);
      camera.position.set(0, 0.4, 7.2);
      camera.lookAt(0, 0, 0);

      const ambient = new THREE.HemisphereLight(0xffffff, 0x93c5fd, 2.6);
      scene.add(ambient);

      const dirLight = new THREE.DirectionalLight(0x3b82f6, 3.5);
      dirLight.position.set(4, 6, 5);
      scene.add(dirLight);

      const accentLight = new THREE.PointLight(0x60a5fa, 2.8, 12);
      accentLight.position.set(-3, -2, 3);
      scene.add(accentLight);

      const rootGroup = new THREE.Group();
      scene.add(rootGroup);

      const track = (geo, mat) => {
        geometries.push(geo);
        materials.push(mat);
        return new THREE.Mesh(geo, mat);
      };

      const ringGeo1 = new THREE.TorusGeometry(2.35, 0.025, 16, 84);
      const ringMat1 = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x2563eb,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.55,
        roughness: 0.2,
      });
      const orbitRing1 = track(ringGeo1, ringMat1);
      orbitRing1.rotation.x = Math.PI * 0.36;
      orbitRing1.rotation.y = -Math.PI * 0.12;
      rootGroup.add(orbitRing1);

      const ringGeo2 = new THREE.TorusGeometry(1.9, 0.02, 16, 72);
      const ringMat2 = new THREE.MeshStandardMaterial({
        color: 0x60a5fa,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.42,
        roughness: 0.3,
      });
      const orbitRing2 = track(ringGeo2, ringMat2);
      orbitRing2.rotation.x = -Math.PI * 0.28;
      orbitRing2.rotation.z = Math.PI * 0.22;
      rootGroup.add(orbitRing2);

      const nodeConfigs = [
        { pos: [-2.15, 1.05, 0.6], size: 0.34, color: 0x2563eb, speed: 1.3, phase: 0 },
        { pos: [2.2, 0.95, 0.4], size: 0.3, color: 0x3b82f6, speed: 1.1, phase: 1.4 },
        { pos: [-1.95, -1.05, 0.5], size: 0.26, color: 0x0ea5e9, speed: 1.5, phase: 2.6 },
        { pos: [2.05, -0.95, 0.7], size: 0.32, color: 0x1d4ed8, speed: 1.2, phase: 3.8 },
        { pos: [0, 1.68, -0.4], size: 0.24, color: 0x60a5fa, speed: 1.6, phase: 4.9 },
      ];

      const floatingNodes = nodeConfigs.map(cfg => {
        const geo = new THREE.OctahedronGeometry(cfg.size, 0);
        const mat = new THREE.MeshStandardMaterial({
          color: cfg.color,
          emissive: cfg.color,
          emissiveIntensity: 0.22,
          roughness: 0.25,
          metalness: 0.35,
        });
        const mesh = track(geo, mat);
        mesh.position.set(...cfg.pos);
        rootGroup.add(mesh);
        return { mesh, basePos: cfg.pos, speed: cfg.speed, phase: cfg.phase };
      });

      const resize = () => {
        const rect = host.getBoundingClientRect();
        const width = rect.width || 360;
        const height = rect.height || 265;
        renderer.setSize(width, height);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      };

      observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
      observer?.observe(host);
      resize();

      const startTime = performance.now();
      const animate = now => {
        if (disposed || document.visibilityState==='hidden') {frameId=null;return;}
        const t = (now - startTime) * 0.001;
        const ptr = pointerRef.current;
        ptr.x += (ptr.targetX - ptr.x) * 0.08;
        ptr.y += (ptr.targetY - ptr.y) * 0.08;

        orbitRing1.rotation.z = t * 0.38;
        orbitRing2.rotation.y = -t * 0.46;

        rootGroup.rotation.y = ptr.x * 0.42 + Math.sin(t * 0.55) * 0.12;
        rootGroup.rotation.x = -ptr.y * 0.28 + Math.cos(t * 0.45) * 0.08;

        for (const node of floatingNodes) {
          node.mesh.position.y = node.basePos[1] + Math.sin(t * node.speed + node.phase) * 0.16;
          node.mesh.rotation.x = t * 0.9 + node.phase;
          node.mesh.rotation.y = t * 1.1 + node.phase;
        }

        renderer.render(scene, camera);
        if (!reducedMotion) {
          frameId = window.requestAnimationFrame(animate);
        }
      };

      const visibility=()=>{if(document.visibilityState==='hidden'){if(frameId)window.cancelAnimationFrame(frameId);frameId=null;}else if(!frameId&&!reducedMotion)frameId=window.requestAnimationFrame(animate);};
      document.addEventListener('visibilitychange',visibility);removeVisibility=()=>document.removeEventListener('visibilitychange',visibility);
      if (!reducedMotion) {
        frameId = window.requestAnimationFrame(animate);
      } else {
        renderer.render(scene, camera);
      }
    }).catch(() => {});

    return () => {
      disposed = true;
      removeVisibility();
      if (frameId) window.cancelAnimationFrame(frameId);
      observer?.disconnect();
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [enabled3d]);

  function handlePointerMove(event) {
    if(!enabled3d)return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = (event.clientX - rect.left) / rect.width - 0.5;
    const normY = (event.clientY - rect.top) / rect.height - 0.5;
    pointerRef.current.targetX = normX;
    pointerRef.current.targetY = normY;
    setTiltStyle({
      transform: `perspective(900px) rotateX(${(-normY * 11).toFixed(2)}deg) rotateY(${(normX * 14).toFixed(2)}deg) translateZ(6px)`,
    });
  }

  function handlePointerLeave() {
    pointerRef.current.targetX = 0;
    pointerRef.current.targetY = 0;
    setTiltStyle({
      transform: 'perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0px)',
    });
  }

  return (
    <div
      ref={containerRef}
      className="login-hero-illustration login-hero-3d-stage"
      role="group"
      aria-label="Minh họa hỗ trợ CNTT BTEC FPT"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <button type="button" className="login-visual-toggle" aria-pressed={enabled3d} onClick={()=>{setEnabled3d(value=>!value);setTiltStyle({});}}>{enabled3d?'Tắt hiệu ứng 3D':'Bật hiệu ứng 3D (tùy chọn)'}</button>
      <div ref={canvasHostRef} className="login-hero-webgl-canvas" aria-hidden="true" />
      <div className="login-hero-tilt-card" style={tiltStyle}>
        <svg
          className="login-hero-svg"
          viewBox="0 0 380 280"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="skyGlow" x1="190" y1="16" x2="190" y2="250" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#E6F0FD" stopOpacity="0.82" />
              <stop offset="1" stopColor="#F5F8FD" stopOpacity="0.2" />
            </linearGradient>
            <linearGradient id="screenBg" x1="110" y1="88" x2="275" y2="198" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#F8FBFF" />
              <stop offset="1" stopColor="#EBF3FE" />
            </linearGradient>
            <linearGradient id="blueBadge" x1="150" y1="115" x2="190" y2="155" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#3B82F6" />
              <stop offset="1" stopColor="#2563EB" />
            </linearGradient>
          </defs>

          {/* Soft ambient backdrop */}
          <ellipse cx="195" cy="142" rx="158" ry="108" fill="url(#skyGlow)" />
          <ellipse cx="192" cy="236" rx="160" ry="14" fill="#DCE7F7" fillOpacity="0.7" />

          {/* Campus building silhouette behind */}
          <g className="svg-layer-back" opacity="0.72">
            <rect x="44" y="96" width="54" height="122" rx="4" fill="#DCE8F8" />
            <rect x="54" y="110" width="12" height="14" rx="2" fill="#F0F6FE" />
            <rect x="74" y="110" width="12" height="14" rx="2" fill="#F0F6FE" />
            <rect x="54" y="132" width="12" height="14" rx="2" fill="#F0F6FE" />
            <rect x="74" y="132" width="12" height="14" rx="2" fill="#F0F6FE" />
            <rect x="54" y="154" width="12" height="14" rx="2" fill="#F0F6FE" />
            <rect x="74" y="154" width="12" height="14" rx="2" fill="#F0F6FE" />

            <rect x="94" y="64" width="144" height="154" rx="5" fill="#D0E1F7" />
            <path d="M88 66L166 28L244 66H88Z" fill="#C2D7F4" />
            <circle cx="166" cy="50" r="9" fill="#F4F8FF" stroke="#9AB9E8" strokeWidth="2" />
            <path d="M166 45V50L170 52" stroke="#2563EB" strokeWidth="1.6" strokeLinecap="round" />

            <rect x="110" y="78" width="16" height="22" rx="2.5" fill="#EAF2FD" />
            <rect x="136" y="78" width="16" height="22" rx="2.5" fill="#EAF2FD" />
            <rect x="180" y="78" width="16" height="22" rx="2.5" fill="#EAF2FD" />
            <rect x="206" y="78" width="16" height="22" rx="2.5" fill="#EAF2FD" />

            <rect x="234" y="88" width="66" height="130" rx="4" fill="#DCE8F8" />
            <rect x="248" y="104" width="14" height="15" rx="2" fill="#F0F6FE" />
            <rect x="272" y="104" width="14" height="15" rx="2" fill="#F0F6FE" />
            <rect x="248" y="128" width="14" height="15" rx="2" fill="#F0F6FE" />
            <rect x="272" y="128" width="14" height="15" rx="2" fill="#F0F6FE" />
            <rect x="248" y="152" width="14" height="15" rx="2" fill="#F0F6FE" />
            <rect x="272" y="152" width="14" height="15" rx="2" fill="#F0F6FE" />
          </g>

          {/* Subtle network nodes & tech connection lines */}
          <g className="svg-layer-nodes">
            <path d="M68 62L108 76M282 54L244 72" stroke="#60A5FA" strokeWidth="1.6" strokeDasharray="3 3" />
            <circle cx="66" cy="61" r="5" fill="#3B82F6" />
            <circle cx="285" cy="53" r="4.5" fill="#2563EB" />
            <circle cx="318" cy="108" r="4" fill="#60A5FA" />
          </g>

          {/* Desk surface line */}
          <rect x="24" y="226" width="332" height="6" rx="3" fill="#C7D8EE" />

          {/* Study books stack (left foreground) */}
          <g className="svg-layer-front-left">
            <rect x="34" y="208" width="76" height="18" rx="4" fill="#2563EB" />
            <rect x="38" y="212" width="68" height="10" rx="2" fill="#EFF6FF" />
            <line x1="44" y1="217" x2="98" y2="217" stroke="#BFDBFE" strokeWidth="1.5" />
            <rect x="40" y="191" width="68" height="17" rx="4" fill="#1E3A8A" />
            <rect x="44" y="195" width="60" height="9" rx="2" fill="#F8FAFC" />
            <rect x="54" y="191" width="8" height="14" fill="#3B82F6" />

            <polygon points="74,167 110,179 74,191 38,179" fill="#0F2345" />
            <path d="M54 184V193C54 196 63 199 74 199C85 199 94 196 94 193V184" fill="#1E3A5F" />
            <path d="M102 181V197" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
            <circle cx="102" cy="198" r="2.6" fill="#F59E0B" />
          </g>

          {/* Open Laptop (center-right main focal element) */}
          <g className="svg-layer-laptop">
            <rect x="104" y="84" width="184" height="124" rx="10" fill="#1E3A5F" stroke="#0F2345" strokeWidth="2" />
            <rect x="112" y="92" width="168" height="106" rx="6" fill="url(#screenBg)" />

            <rect x="112" y="92" width="168" height="16" rx="6" fill="#DCE8F9" />
            <circle cx="122" cy="100" r="2.5" fill="#60A5FA" />
            <circle cx="130" cy="100" r="2.5" fill="#93C5FD" />
            <circle cx="138" cy="100" r="2.5" fill="#BFDBFE" />
            <rect x="152" y="97" width="64" height="6" rx="3" fill="#FFFFFF" />

            <rect x="124" y="118" width="54" height="66" rx="9" fill="#FFFFFF" stroke="#D5E3F7" strokeWidth="1.5" />
            <circle cx="151" cy="143" r="16" fill="url(#blueBadge)" />
            <path d="M143 144V141C143 136.582 146.582 133 151 133C155.418 133 159 136.582 159 141V144" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="141" y="142" width="4" height="7" rx="2" fill="#FFFFFF" />
            <rect x="157" y="142" width="4" height="7" rx="2" fill="#FFFFFF" />
            <path d="M158 148C158 150.5 155.5 152 152 152H149" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
            <rect x="135" y="167" width="32" height="5" rx="2.5" fill="#BFD6F6" />
            <rect x="141" y="175" width="20" height="4" rx="2" fill="#DCE8F8" />

            <rect x="186" y="118" width="82" height="66" rx="9" fill="#FFFFFF" stroke="#D5E3F7" strokeWidth="1.5" />
            <circle cx="198" cy="132" r="5.5" fill="#DCFCE7" />
            <path d="M195.5 132L197.3 133.8L200.8 130.2" stroke="#16A34A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="208" y="128" width="48" height="4.5" rx="2.25" fill="#2563EB" />
            <rect x="208" y="135" width="32" height="3.5" rx="1.75" fill="#CBD5E1" />

            <circle cx="198" cy="151" r="5.5" fill="#DBEAFE" />
            <path d="M195.5 151L197.3 152.8L200.8 149.2" stroke="#2563EB" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="208" y="147" width="44" height="4.5" rx="2.25" fill="#3B82F6" />
            <rect x="208" y="154" width="28" height="3.5" rx="1.75" fill="#CBD5E1" />

            <circle cx="198" cy="170" r="5.5" fill="#DBEAFE" />
            <path d="M195.5 170L197.3 171.8L200.8 168.2" stroke="#2563EB" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="208" y="166" width="50" height="4.5" rx="2.25" fill="#60A5FA" />
            <rect x="208" y="173" width="36" height="3.5" rx="1.75" fill="#CBD5E1" />

            <path d="M88 208H304L292 224H100L88 208Z" fill="#94A9C9" />
            <rect x="96" y="205" width="200" height="5" rx="2.5" fill="#CBD8EC" />
            <rect x="176" y="208" width="40" height="3" rx="1.5" fill="#64748B" />
          </g>

          {/* Small Potted Plant (right foreground) */}
          <g className="svg-layer-plant">
            <path d="M326 196C316 184 314 170 322 162C330 170 330 183 326 196Z" fill="#3B82F6" />
            <path d="M329 197C331 181 341 169 351 167C349 179 340 191 329 197Z" fill="#2563EB" />
            <path d="M324 198C312 192 303 183 302 174C312 176 320 186 324 198Z" fill="#60A5FA" />
            <path d="M311 196H343L338 226H316L311 196Z" fill="#E2ECF9" stroke="#9AB4D8" strokeWidth="1.5" />
            <rect x="308" y="192" width="38" height="6" rx="3" fill="#BFD3EE" />
          </g>
        </svg>
      </div>
    </div>
  );
}
