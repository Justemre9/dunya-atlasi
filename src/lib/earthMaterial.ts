import * as THREE from "three";

/**
 * Gerçekçi dünya kabuğu:
 *  - gündüz tarafı uydu görüntüsü, gece tarafı şehir ışıkları
 *  - alacakaranlıkta yumuşak geçiş ve hafif turuncu ton
 *  - okyanuslarda güneş yansıması
 * dayNight = 0 olduğunda ışık kameradan gelir (her yer gündüz).
 */
const vertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vNormalW = normalize(normal);
    vNormalV = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform sampler2D dayTex;
  uniform sampler2D nightTex;
  uniform sampler2D waterTex;
  uniform vec3 sunDir;      // dünya koordinatlarında, birim
  uniform float dayNight;   // 0..1 (geçişli)
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying vec3 vViewPos;

  void main() {
    vec3 V = normalize(vViewPos);
    vec3 Nv = normalize(vNormalV);
    vec3 Lsun = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);
    // gece-gündüz kapalıyken ışık kameranın biraz üstünden gelir
    vec3 Lcam = normalize(vec3(0.25, 0.35, 1.0));
    vec3 L = normalize(mix(Lcam, Lsun, dayNight));

    float cosA = dot(Nv, L);
    float dayMix = mix(1.0, smoothstep(-0.10, 0.20, cosA), dayNight);
    float diffuse = mix(0.55 + 0.55 * max(dot(Nv, Lcam), 0.0), 0.12 + 0.95 * max(cosA, 0.0), dayNight);

    vec3 day = texture2D(dayTex, vUv).rgb;
    vec3 night = texture2D(nightTex, vUv).rgb;
    float water = texture2D(waterTex, vUv).r;

    vec3 dayCol = day * diffuse;
    // okyanus yansıması
    vec3 R = reflect(-L, Nv);
    float spec = pow(max(dot(R, V), 0.0), 28.0) * water * 0.55;
    dayCol += vec3(1.0, 0.95, 0.85) * spec * dayMix;

    vec3 nightCol = night * vec3(1.15, 1.0, 0.8) * 1.35 + day * 0.035;
    vec3 col = mix(nightCol, dayCol, dayMix);

    // alacakaranlık tonu
    float twilight = clamp(1.0 - abs(cosA) * 6.0, 0.0, 1.0) * dayNight;
    col += vec3(0.45, 0.18, 0.05) * twilight * 0.18;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createEarthMaterial(urls: { day: string; night: string; water: string }) {
  const loader = new THREE.TextureLoader();
  const load = (url: string) => {
    const t = loader.load(url);
    t.anisotropy = 4;
    return t;
  };
  return new THREE.ShaderMaterial({
    uniforms: {
      dayTex: { value: load(urls.day) },
      nightTex: { value: load(urls.night) },
      waterTex: { value: load(urls.water) },
      sunDir: { value: new THREE.Vector3(1, 0, 0) },
      dayNight: { value: 0 },
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  });
}
