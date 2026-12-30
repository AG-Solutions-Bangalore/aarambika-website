import { useEffect, useRef, useState } from 'react'
import { damp2 } from 'maath/easing'
import type { SceneProps } from './CinematicHome'
import { gardenBirds } from './gardenBirds'
import { createGardenEnvironment, type GardenEnvironmentHandle } from './gardenEnvironment'
import { upgradeGltfPbr, type PbrUpgradeHandle } from './pbrMaterials'
import { BloomEffect, EffectComposer, EffectPass, RenderPass, ToneMappingEffect, ToneMappingMode } from 'postprocessing'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { porchLanterns } from './porchLanterns'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  loadFacadeConfig,
  type FacadeConfig,
  type ToneMappingName,
} from './facadeConfig'

const POST_TONE = {
  ACESFilmic: ToneMappingMode.ACES_FILMIC,
  Neutral: ToneMappingMode.NEUTRAL,
  Reinhard: ToneMappingMode.REINHARD,
  Linear: ToneMappingMode.LINEAR,
}

const TONE_MAP: Record<ToneMappingName, THREE.ToneMapping> = {
  ACESFilmic: THREE.ACESFilmicToneMapping,
  Neutral: THREE.NeutralToneMapping,
  Reinhard: THREE.ReinhardToneMapping,
  Linear: THREE.LinearToneMapping,
}

const MODEL_URL = '/models/aarambika-concept.glb'
const MOBILE_MODEL_URL = '/models/aarambika-concept.mobile.glb'

/** Phones and bandwidth-saver clients get the compact GLB: simplified topology and 512px textures. */
function pickModelUrl(): string {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  const lowBandwidth = !!conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? '')
  const compactDevice = window.matchMedia('(max-width: 820px), (pointer: coarse)').matches
  return compactDevice || lowBandwidth ? MOBILE_MODEL_URL : MODEL_URL
}

type WindKind = 'fern' | 'tree' | 'shrub'

// Only living foliage sways. Solid ground surfaces (the lawn and terrain) stay
// completely still so the estate reads as solid architecture, not a moving plane.
const WIND_KIND_BY_MATERIAL: Record<string, WindKind> = {
  Fern: 'fern',
  'Tree small leaves': 'tree',
  'Island leaves': 'tree',
  'Big tree leaves': 'tree',
  'Tropical leaves': 'shrub',
  'Palm shade': 'tree',
  'Palm leaf': 'tree',
  'Palm light': 'tree',
}

export function FacadeExperience({ onReady, onSceneReady, onPhase, onProgress, onError, revealed = true }: SceneProps) {
  const host = useRef<HTMLDivElement>(null)
  const section = useRef<HTMLElement>(null)
  const onReadyRef = useRef(onReady)
  const onSceneReadyRef = useRef(onSceneReady)
  const onPhaseRef = useRef(onPhase)
  const onProgressRef = useRef(onProgress)
  const onErrorRef = useRef(onError)
  const revealedRef = useRef(revealed)
  const startAutoRef = useRef<(() => void) | null>(null)
  const [failed, setFailed] = useState(false)
  const [orbitActive] = useState(() => loadFacadeConfig().mode === 'orbit')

  useEffect(() => {
    onReadyRef.current = onReady
    onSceneReadyRef.current = onSceneReady
    onPhaseRef.current = onPhase
    onProgressRef.current = onProgress
    onErrorRef.current = onError
  }, [onReady, onSceneReady, onPhase, onProgress, onError])

  useEffect(() => {
    revealedRef.current = revealed
    if (revealed) startAutoRef.current?.()
  }, [revealed])

  useEffect(() => { if (failed) onReadyRef.current?.(false) }, [failed])

  useEffect(() => {
    const el = host.current
    const root = section.current
    if (!el || !root) return

    let disposed = false
    let failedScene = false
    let raf = 0
    let renderer: THREE.WebGLRenderer
    const failScene = (message: string, err?: unknown) => {
      if (disposed || failedScene) return
      failedScene = true
      if (err !== undefined) console.error(message, err)
      onErrorRef.current?.(message)
      setFailed(true)
    }
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false })
    } catch (err) {
      queueMicrotask(() => {
        failScene('Unable to initialize WebGL rendering for the 3D scene.', err)
      })
      return
    }

    const cfg: FacadeConfig = loadFacadeConfig()

    const coarsePointer = matchMedia('(pointer: coarse)').matches
    const basePixelCap = coarsePointer ? 1.25 : 1.35
    let renderScale = 1
    const applyPixelRatio = () => renderer.setPixelRatio(Math.min(devicePixelRatio, basePixelCap) * renderScale)
    applyPixelRatio()
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = TONE_MAP[cfg.toneMapping] ?? THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = cfg.exposure
    renderer.shadowMap.enabled = cfg.shadows
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.domElement.style.opacity = '0'
    let presented = false
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(cfg.fov, 1, 0.1, 2000)
    // Bloom is opt-in: the direct renderer path is far cheaper on integrated GPUs and phones.
    const post = cfg.bloomEnabled && el.clientWidth >= 960 && renderer.extensions.has('EXT_color_buffer_float')
    const composer = post ? new EffectComposer(renderer, {
      frameBufferType: THREE.HalfFloatType, multisampling: 0,
    }) : null
    const tone = composer ? new ToneMappingEffect({ mode: POST_TONE[cfg.toneMapping] }) : null
    const bloom = composer
      ? new BloomEffect({
          luminanceThreshold: cfg.bloomThreshold,
          intensity: cfg.bloomEnabled ? cfg.bloomIntensity : 0,
          mipmapBlur: true,
          radius: cfg.bloomRadius,
        })
      : null
    if (composer && tone && bloom) {
      renderer.toneMapping = THREE.NoToneMapping
      composer.addPass(new RenderPass(scene, camera))
      composer.addPass(new EffectPass(camera, bloom, tone))
    }
    const glazing = new Set<THREE.MeshStandardMaterial>()
    const reflectGarden = (m: THREE.MeshStandardMaterial) => {
      m.envMap = scene.environment
      m.envMapRotation.set(.055, -2.52, 0)
      m.envMapIntensity = 1.05
      m.roughness = .055
      m.color.set(m.name === 'Gable warm glazing' ? '#b4977e' : '#835433')
      m.needsUpdate = true
    }
    // Explicit scene-readiness pipeline: assets -> compileAsync -> valid rendered frame -> FIRST_FRAME_RENDERED.
    let assetsReady = false
    let hdrLoaded = false
    let initStarted = false
    let sceneReady = false
    let triggerInit: (() => void) | null = null
    onPhaseRef.current?.('LOADING')
    const manager = new THREE.LoadingManager(() => {
      assetsReady = true
      if (!disposed && !failedScene) {
        stage.parentElement?.style.setProperty('--download', '0.96')
        onProgressRef.current?.(0.96)
        triggerInit?.()
      }
    })
    new HDRLoader(manager).load(
      '/models/spruit_sunrise_1k.hdr',
      texture => {
        if (disposed) return texture.dispose()
        hdrLoaded = true
        texture.mapping = THREE.EquirectangularReflectionMapping
        scene.environment = texture
        scene.environmentIntensity = cfg.envIntensity
        scene.environmentRotation.y = 1.7
        glazing.forEach(reflectGarden)
        triggerInit?.()
      },
      undefined,
      err => {
        failScene('Unable to load lighting environment assets. Please retry.', err)
      },
    )
    const sky = new THREE.Color(cfg.dawnColor)
    const dawn = new THREE.Color(cfg.dawnColor)
    const dusk = new THREE.Color(cfg.duskColor)
    scene.background = sky

    const fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar)
    scene.fog = cfg.fogEnabled ? fog : null

    // Shared wind + cloud drift clock
    const windTime = { value: 0 }

    // Official Three.js physical Preetham Rayleigh+Mie Sky with Beer-powder clouds & optical solar disc.
    const skyObj = new Sky()
    // Sky writes far-plane depth. Draw after opaque geometry so depth testing
    // can reject covered pixels before running the atmospheric shader.
    skyObj.renderOrder = 1000
    skyObj.scale.setScalar(1400)
    // Expose live uniforms for solar disc intensity & HDR clamp so Bloom gives a clean halo, never a whiteout.
    skyObj.material.fragmentShader = skyObj.material.fragmentShader
      .replace(
        'uniform float time;',
        'uniform float time;\n\t\tuniform float uSunGlow;\n\t\tuniform float uMaxRadiance;',
      )
      .replace(
        'vec3 sundiscColor = ( 760.0 * sundisc ) * min( vSunE * Fex, 80.0 );',
        'vec3 sundiscColor = ( uSunGlow * sundisc ) * min( vSunE * Fex, vec3( 1.2 ) );',
      )
      .replace(
        'gl_FragColor = vec4( texColor, 1.0 );',
        'texColor = min( texColor, vec3( uMaxRadiance ) );\n\t\t\tgl_FragColor = vec4( texColor, 1.0 );',
      )
    skyObj.material.needsUpdate = true
    const skyUniforms = skyObj.material.uniforms
    skyUniforms.uSunGlow = { value: cfg.skySunGlow }
    skyUniforms.uMaxRadiance = { value: cfg.skyMaxRadiance }
    skyUniforms.turbidity.value = cfg.skyTurbidity
    skyUniforms.rayleigh.value = cfg.skyRayleigh
    skyUniforms.mieCoefficient.value = cfg.skyMieCoefficient
    skyUniforms.mieDirectionalG.value = cfg.skyMieDirectionalG
    skyUniforms.cloudScale.value = cfg.cloudScale
    skyUniforms.cloudSpeed.value = cfg.cloudSpeed
    skyUniforms.cloudCoverage.value = cfg.cloudCoverage
    skyUniforms.cloudDensity.value = cfg.cloudDensity
    skyUniforms.cloudElevation.value = cfg.cloudElevation
    skyUniforms.showSunDisc.value = cfg.skyShowSunDisc ? 1 : 0
    const sunDir = new THREE.Vector3(cfg.sunStartX, cfg.sunStartY, cfg.sunStartZ).normalize()
    skyUniforms.sunPosition.value.copy(sunDir).multiplyScalar(450000)
    scene.add(skyObj)

    // Real painted alpha cloud wisps drifting softly across the upper sky & dive path.
    const texLoader = new THREE.TextureLoader(manager)
    const cloudsBack = texLoader.load('/images/clouds-back.png')
    const cloudsFront = texLoader.load('/images/clouds-front.png')
    const cloudGeo = new THREE.PlaneGeometry(1, 1)
    const flyClouds: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; baseOpacity: number; baseX: number; speed: number; phase: number }> = []
    const cloudCardDefs: Array<[THREE.Texture, number, number, number, number, number, number, number]> = [
      // [tex, x, y, z, width, height, opacity, driftSpeed]
      [cloudsBack, -28, 19.5, 30, 38, 15, 0.34, 0.16],
      [cloudsFront, -11, 20.8, 28, 34, 14, 0.30, -0.14],
      [cloudsBack, -26, 15.2, 24, 30, 12, 0.24, 0.12],
      [cloudsFront, -8, 16.5, 22, 32, 13, 0.22, -0.11],
      [cloudsBack, -42, 22.0, 12, 48, 18, 0.26, 0.09],
      [cloudsFront, -16, 26.5, -18, 56, 20, 0.22, 0.08],
    ]
    for (let i = 0; i < cloudCardDefs.length; i++) {
      const [tex, cx, cy, cz, cw, ch, op, speed] = cloudCardDefs[i]
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(cfg.cloudLitColor).lerp(new THREE.Color(cfg.cloudShadowColor), 0.2),
        transparent: true,
        opacity: op,
        depthWrite: false,
        fog: false,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(cloudGeo, mat)
      mesh.position.set(cx, cy, cz)
      mesh.scale.set(cw, ch, 1)
      mesh.renderOrder = 2
      scene.add(mesh)
      flyClouds.push({ mesh, mat, baseOpacity: op, baseX: cx, speed, phase: i * 1.15 })
    }

    const fly = gardenBirds(scene)
    const gaze = new THREE.Vector2()
    const pointer = new THREE.Vector2()
    const track = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return
      const rect = el.getBoundingClientRect()
      pointer.set(2 * (e.clientX - rect.left) / rect.width - 1, 1 - 2 * (e.clientY - rect.top) / rect.height)
    }
    const reset = () => pointer.set(0, 0)
    const stage = root.parentElement!
    stage.addEventListener('pointermove', track)
    stage.addEventListener('pointerleave', reset)

    const hemi = new THREE.HemisphereLight(cfg.hemiSkyColor, cfg.hemiGroundColor, cfg.hemiIntensity)
    scene.add(hemi)

    const ambient = new THREE.AmbientLight(cfg.ambientColor, cfg.ambientIntensity)
    scene.add(ambient)

    // Warm front-left fill so the facade glows while the visible sun sits low behind the house.
    const fill = new THREE.DirectionalLight(cfg.fillColor, cfg.fillIntensity)
    fill.position.set(cfg.fillX, cfg.fillY, cfg.fillZ)
    fill.castShadow = cfg.shadows
    fill.shadow.mapSize.set(512, 512)
    Object.assign(fill.shadow.camera, { left: -17, right: 17, top: 14, bottom: -17, near: 1, far: 85 })
    fill.shadow.camera.updateProjectionMatrix()
    fill.shadow.normalBias = .032
    fill.shadow.radius = 3
    fill.shadow.autoUpdate = false
    fill.shadow.needsUpdate = true
    scene.add(fill)

    const sun = new THREE.DirectionalLight(cfg.sunColor, cfg.sunIntensity)
    sun.position.set(cfg.sunStartX, cfg.sunStartY, cfg.sunStartZ)
    sun.castShadow = cfg.shadows
    const shadowSize = el.clientWidth < 820 ? 512 : 1024
    sun.shadow.mapSize.set(shadowSize, shadowSize)
    Object.assign(sun.shadow.camera, {
      left: -56,
      right: 56,
      top: 46,
      bottom: -42,
      near: 1,
      far: 200,
    })
    sun.shadow.bias = cfg.shadowBias
    sun.shadow.normalBias = cfg.shadowNormalBias
    sun.shadow.radius = 2.4
    sun.shadow.camera.updateProjectionMatrix()
    scene.add(sun)

    // Interactive OrbitControls (active when mode === 'orbit')
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.06
    controls.target.set(cfg.targetX, cfg.targetY, cfg.targetZ)
    controls.enabled = cfg.mode === 'orbit'
    controls.autoRotate = cfg.autoRotate
    controls.autoRotateSpeed = cfg.autoRotateSpeed
    controls.update()

    // Smooth descent from configured start pose to end pose without overshooting backward.
    const posPoints = [0, 0.25, 0.5, 0.75, 1].map(
      (t) =>
        new THREE.Vector3(
          THREE.MathUtils.lerp(cfg.camStartX, cfg.camEndX, t),
          THREE.MathUtils.lerp(cfg.camStartY, cfg.camEndY, t),
          THREE.MathUtils.lerp(cfg.camStartZ, cfg.camEndZ, t),
        ),
    )
    const tgtPoints = [0, 0.25, 0.5, 0.75, 1].map(
      (t) =>
        new THREE.Vector3(
          THREE.MathUtils.lerp(cfg.targetX, cfg.targetEndX, t),
          THREE.MathUtils.lerp(cfg.targetY, cfg.targetEndY, t),
          THREE.MathUtils.lerp(cfg.targetZ, cfg.targetEndZ, t),
        ),
    )
    const posCurve = new THREE.CatmullRomCurve3(posPoints, false, 'centripetal', 0.5)
    const tgtCurve = new THREE.CatmullRomCurve3(tgtPoints, false, 'centripetal', 0.5)
    const curvePos = new THREE.Vector3()
    const curveTgt = new THREE.Vector3()

    // Wind reaction: gentle sway for ferns, trees and shrubs only.
    const windPatched = new WeakSet<THREE.Material>()
    const patchWind = (mat: THREE.Material, kind: WindKind) => {
      if (windPatched.has(mat)) return
      windPatched.add(mat)
      const normalsByKind: Record<WindKind, string> = {
        fern: `float fH=clamp((position.y-0.70)/0.55,0.0,1.0);
             float fBend=fH*fH;
             float fPhase=uTime*1.7+position.x*0.85+position.z*0.65;
             float fPhase2=uTime*2.9+position.x*2.1-position.z*1.6;
             float fSway=sin(fPhase)*0.6+sin(fPhase2)*0.25+0.35*sin(uTime*0.55+position.x*0.12+position.z*0.09);`,
        tree: `float tH=clamp(position.y/5.5,0.0,1.0);
             vec4 tWp=modelMatrix*vec4(position,1.0);
             float tPh=uTime*1.15+tWp.x*0.42+tWp.z*0.36;
             float tPh2=uTime*2.4+tWp.x*1.25-tWp.z*1.05;
             float tSway=sin(tPh)*0.6+sin(tPh2)*0.3+0.3*sin(uTime*0.42+tWp.x*0.11+tWp.z*0.09);
             objectNormal.x+=cos(tPh)*0.18*tH;
             objectNormal.z+=cos(tPh2)*0.12*tH;
             objectNormal=normalize(objectNormal);`,
        shrub: `float sH=clamp(position.y/0.6,0.0,1.0);
             vec4 sWp=modelMatrix*vec4(position,1.0);
             float sPh=uTime*2.1+sWp.x*1.7+sWp.z*1.35;
             float sPh2=uTime*3.4+sWp.x*3.1-sWp.z*2.6;
             float sSway=sin(sPh)*0.6+sin(sPh2)*0.3;`,
      }
      const motionByKind: Record<WindKind, string> = {
        fern: `transformed.x+=fSway*0.06*fBend;
             transformed.z+=sin(fPhase*0.9+1.3)*0.04*fBend;
             transformed.y-=abs(fSway)*fSway*0.012*fBend;`,
        tree: `float tBend=tH*tH;
             transformed.x+=tSway*0.15*tBend;
             transformed.z+=sin(tPh*0.8+1.7)*0.09*tBend;
             transformed.y-=abs(tSway)*tSway*0.02*tBend;`,
        shrub: `float sBend=sH*sH;
             transformed.x+=sSway*0.045*sBend;
             transformed.z+=sin(sPh*0.9+1.1)*0.03*sBend;
             transformed.y-=abs(sSway)*sSway*0.008*sBend;`,
      }
      const normals = normalsByKind[kind]
      const motion = motionByKind[kind]
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = windTime
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normals}`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>\n${motion}`)
      }
      mat.customProgramCacheKey = () => `wind-${kind}`
      mat.needsUpdate = true
    }

    let swing: ReturnType<typeof porchLanterns> | undefined
    let model: THREE.Object3D | undefined
    let pbrHandle: PbrUpgradeHandle | undefined
    let gardenEnv: GardenEnvironmentHandle | undefined
    const glbTreeMeshes: THREE.Mesh[] = []
    const glbGrassMeshes: THREE.Mesh[] = []
    const glbLawnMats: THREE.MeshStandardMaterial[] = []
    let autoStart = performance.now()
    let lastPct = -1
    // The source GLB repeats 25 unique plant meshes across 284 nodes (512 draw calls).
    // Re-pack the whole "Trees" subtree into InstancedMesh batches with the same
    // local transforms so the GPU sees ~50 draws instead of ~500.
    const batchStaticFlora = (root: THREE.Object3D) => {
      const trees = root.getObjectByName('Trees')
      if (!trees) return
      root.updateMatrixWorld(true)
      const invModel = new THREE.Matrix4().copy(root.matrixWorld).invert()
      const local = new THREE.Matrix4()
      type Batch = {
        geometry: THREE.BufferGeometry
        material: THREE.Material
        castShadow: boolean
        tree: boolean
        grass: boolean
        matrices: THREE.Matrix4[]
      }
      const buckets = new Map<string, Batch>()
      const sources: THREE.Mesh[] = []
      trees.traverse((o) => { if (o instanceof THREE.Mesh) sources.push(o) })
      for (const mesh of sources) {
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        if (!mat || !mesh.geometry) continue
        const nm = (mesh.name || '').replace(/_/g, ' ')
        const tree = /big tree|coconut palm|courtyard tree|island tree|tree small|tropical plant|shrub|periwinkle/i.test(nm)
        const grass = mat.name === 'Grass blades'
        const key = `${mesh.geometry.uuid}|${mat.uuid}|${mesh.castShadow ? 1 : 0}|${tree ? 1 : 0}|${grass ? 1 : 0}`
        let b = buckets.get(key)
        if (!b) {
          b = { geometry: mesh.geometry, material: mat, castShadow: mesh.castShadow, tree, grass, matrices: [] }
          buckets.set(key, b)
        }
        local.multiplyMatrices(invModel, mesh.matrixWorld)
        b.matrices.push(local.clone())
      }
      for (const mesh of sources) mesh.removeFromParent()
      glbTreeMeshes.length = 0
      glbGrassMeshes.length = 0
      for (const b of buckets.values()) {
        const im = new THREE.InstancedMesh(b.geometry, b.material, b.matrices.length)
        im.castShadow = b.castShadow
        im.receiveShadow = true
        b.matrices.forEach((m, i) => im.setMatrixAt(i, m))
        im.instanceMatrix.needsUpdate = true
        im.computeBoundingSphere()
        root.add(im)
        if (b.tree) glbTreeMeshes.push(im)
        if (b.grass) glbGrassMeshes.push(im)
      }
    }
    const draco = new DRACOLoader()
    draco.setDecoderPath('/draco/')
    draco.preload()
    const gltfLoader = new GLTFLoader(manager)
    gltfLoader.setDRACOLoader(draco)
    gltfLoader.load(
      pickModelUrl(),
      (gltf) => {
        gltf.scene.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            // Tiny ground cover never reads clearly in the shadow map; skip it in the depth pass.
            const nm = (o.name || '').replace(/_/g, ' ')
            o.castShadow = !/grass bermuda|grass medium|shrub 03|shrub sorrel|periwinkle/i.test(nm)
            o.receiveShadow = true
            if (/big tree|coconut palm|courtyard tree|island tree|tree small|tropical plant|shrub|periwinkle/i.test(nm)) {
              glbTreeMeshes.push(o)
            }
            const mats = Array.isArray(o.material) ? o.material : [o.material]
            mats.forEach((m) => {
              if (m instanceof THREE.MeshStandardMaterial) {
                if (m.name === 'Dark teak') m.color.setRGB(2.3, 3.6, 5)
                if (m.name === 'Weathered roof tiles') m.color.setRGB(.86,.76,.73)
                if (m.name === 'Ivory plaster') m.color.setRGB(2.1,1.84,1.49)
                if (/glass|glazing/i.test(m.name)) {
                  glazing.add(m)
                  if (scene.environment) reflectGarden(m)
                }
                if (m.name.startsWith('Garden ') && m.transparent) {
                  m.transparent = false
                  m.depthWrite = true
                  m.alphaTest = .45
                }
                if (m.name === 'Lawn grass') {
                  m.color.set(cfg.grassColor)
                  m.roughness = cfg.grassRoughness
                  glbLawnMats.push(m)
                }
                if (m.name === 'Grass blades') {
                  m.side = THREE.DoubleSide
                  glbGrassMeshes.push(o)
                }
                if (m.map) m.map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
              }
              const kind = WIND_KIND_BY_MATERIAL[m.name]
              if (kind) patchWind(m, kind)
            })
          }
        })
        if (!disposed) {
          model = gltf.scene
          model.position.set(cfg.modelX, cfg.modelY, cfg.modelZ)
          model.rotation.y = THREE.MathUtils.degToRad(cfg.modelRotY)
          model.scale.set(.805,1,.718).multiplyScalar(cfg.modelScale)
          scene.add(model)
          model.updateMatrixWorld(true)
          const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())
          pbrHandle = upgradeGltfPbr(model, scene.environment, maxAniso, manager)
          gardenEnv = createGardenEnvironment(scene, model, windTime, { groundY: 0, maxAniso, manager, pbr: pbrHandle })
          batchStaticFlora(model)
          glbTreeMeshes.forEach((m) => { m.visible = cfg.glbTreesVisible })
          glbGrassMeshes.forEach((m) => { m.visible = cfg.glbGrassBladesVisible })
          gardenEnv.setOptions({
            terrainVisible: cfg.terrainVisible,
            grassColor: cfg.grassColor,
            grassRoughness: cfg.grassRoughness,
            grassRepeat: cfg.grassRepeat,
            roadVisible: cfg.roadVisible,
            roadColor: cfg.roadColor,
            treesVisible: cfg.treesVisible,
            bigTreesVisible: cfg.bigTreesVisible,
            palmsVisible: cfg.palmsVisible,
            islandTreesVisible: cfg.islandTreesVisible,
            smallTreesVisible: cfg.smallTreesVisible,
            treesScale: cfg.treesScale,
            treesTint: cfg.treesTint,
            shrubsVisible: cfg.shrubsVisible,
            shrubsScale: cfg.shrubsScale,
            fernsVisible: cfg.fernsVisible,
            potsVisible: cfg.potsVisible,
            diyasVisible: cfg.diyasVisible,
            diyaIntensity: cfg.diyaIntensity,
          })
          swing = porchLanterns(model)
          autoStart = performance.now()
          triggerInit?.()
        }
      },
      event => {
        if (disposed || failedScene) return
        if (event.total > 0) {
          // Reserve 90–100% for the companion HDR texture and shader compilation.
          const p = Math.min(0.9, Math.max(0, (event.loaded / event.total) * 0.9))
          stage.parentElement?.style.setProperty('--download', String(p))
          const pct = Math.round(p * 100)
          if (pct !== lastPct) {
            lastPct = pct
            onProgressRef.current?.(p)
          }
        } else {
          onProgressRef.current?.(null)
        }
      },
      (err) => {
        if (disposed || (err instanceof DOMException && err.name === 'AbortError')) return
        failScene('Unable to load the 3D venue model. Please check your connection and retry.', err)
      },
    )

    let lastViewW = 0
    let lastViewH = 0
    let lastShift = 0
    const applyViewOffset = (shift: number, force = false): boolean => {
      const w = el.clientWidth
      const h = el.clientHeight || 1
      if (!w) return false
      if (!force && Math.abs(shift - lastShift) <= 0.0005 && w === lastViewW && h === lastViewH) return false
      lastViewW = w
      lastViewH = h
      lastShift = shift
      camera.aspect = w / h
      if (shift < 0.0005) camera.clearViewOffset()
      else camera.setViewOffset(w, h, 0, -h * shift, w, h)
      return true
    }

    const resize = () => {
      const w = el.clientWidth
      const h = el.clientHeight || 1
      if (composer) composer.setSize(w, h)
      else renderer.setSize(w, h)
      camera.aspect = w / h
      camera.fov = w < 700 ? cfg.fovMobile : cfg.fov
      // Shift the horizon down while keeping the vertical pillars parallel.
      const shift = cfg.mode === 'orbit' ? 0 : (w < 700 ? 0.095 : 0.188)
      applyViewOffset(shift, true)
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(el)
    resize()

    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    // Cinematic progress: 0 = start pose, 1 = end pose. Plays automatically on landing.
    const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
    const autoProgress = (now: number) => {
      const duration = Math.max(1, cfg.autoDuration)
      const hold = Math.max(0, cfg.autoHold)
      const t = Math.max(0, (now - autoStart) / 1000)
      if (cfg.autoLoop) {
        const cycle = 2 * (duration + hold)
        const ct = ((t % cycle) + cycle) % cycle
        if (ct < duration) return easeInOut(ct / duration)
        if (ct < duration + hold) return 1
        if (ct < 2 * duration + hold) return 1 - easeInOut((ct - duration - hold) / duration)
        return 0
      }
      return easeInOut(Math.min(1, t / duration))
    }

    const hero = root.closest('[data-hero]')
    let previous = performance.now()
    let lastSun = -1
    let lastShadowRefresh = -1e9
    let perfWindowStart = 0
    let perfCount = 0
    let autoArmed = false
    const perfSamples = new Float32Array(30)

    const applyScenePose = (p: number, travel: number) => {
      if (cfg.mode === 'orbit') {
        if (applyViewOffset(0)) camera.updateProjectionMatrix()
        controls.update()
      } else {
        const mobile = el.clientWidth < 700
        const settleWeight = 0.25 + 0.75 * p
        const extra = Math.max(0, 1.65 - camera.aspect)
        const zOffset = extra * 6.2 * settleWeight
        posCurve.getPoint(p, curvePos)
        tgtCurve.getPoint(p, curveTgt)
        camera.position.set(
          curvePos.x + gaze.x * 0.52 - extra * 1.6 * settleWeight + travel * 2.4,
          curvePos.y + gaze.y * 0.24,
          curvePos.z + zOffset - travel * 3.25,
        )
        camera.lookAt(
          curveTgt.x + extra * 1.05 * settleWeight,
          curveTgt.y,
          curveTgt.z + extra * 1.65 * settleWeight,
        )
        const fov = THREE.MathUtils.lerp(
          mobile ? cfg.fovMobile : cfg.fov,
          mobile ? cfg.fovMobileEnd : cfg.fovEnd,
          p,
        )
        // Classic fixed vertical architectural shift (0 in orbit mode).
        const shift = mobile ? 0.095 : 0.188
        const projChanged = applyViewOffset(shift)
        if (Math.abs(camera.fov - fov) > 0.001 || projChanged) {
          camera.fov = fov
          camera.updateProjectionMatrix()
        }
      }

      sky.lerpColors(dawn, dusk, p)
      sun.position.set(
        THREE.MathUtils.lerp(cfg.sunStartX, cfg.sunEndX, p),
        THREE.MathUtils.lerp(cfg.sunStartY, cfg.sunEndY, p),
        THREE.MathUtils.lerp(cfg.sunStartZ, cfg.sunEndZ, p),
      )
      sunDir.copy(sun.position).normalize()
      skyObj.position.copy(camera.position)
      skyUniforms.sunPosition.value.copy(sunDir).multiplyScalar(450000)
      skyUniforms.time.value = windTime.value
      const altitudeFade = THREE.MathUtils.smoothstep(camera.position.y, 4.5, 11.5)
      for (const fc of flyClouds) {
        if (!cfg.flyCloudsVisible || altitudeFade === 0) {
          fc.mesh.visible = false
          continue
        }
        fc.mesh.position.x = fc.baseX + Math.sin(windTime.value * 0.06 + fc.phase) * fc.speed * 26
        fc.mesh.lookAt(camera.position)
        const dist = camera.position.distanceTo(fc.mesh.position)
        const nearFade = THREE.MathUtils.smoothstep(dist, 4.5, 16.0)
        fc.mat.opacity = fc.baseOpacity * cfg.flyCloudsOpacity * nearFade * altitudeFade
        fc.mesh.visible = fc.mat.opacity > 0.008
      }
      gardenEnv?.cull(camera, sun, fill)
    }

    startAutoRef.current = () => {
      if (autoArmed || !sceneReady) return
      autoArmed = true
      autoStart = performance.now()
    }

    const warmupAndPresent = async () => {
      if (disposed || failedScene || initStarted || !model || !assetsReady || !hdrLoaded) return
      initStarted = true
      onPhaseRef.current?.('ASSETS_READY')
      onPhaseRef.current?.('SCENE_INITIALIZING')
      stage.parentElement?.style.setProperty('--download', '0.98')
      onProgressRef.current?.(0.98)

      applyScenePose(reduced ? 1 : 0, 0)
      sun.shadow.autoUpdate = false
      sun.shadow.needsUpdate = true
      fill.shadow.needsUpdate = true
      if (!reduced) swing?.(0, 0, 0)
      scene.updateMatrixWorld(true)

      try {
        if (typeof renderer.compileAsync === 'function') {
          await renderer.compileAsync(scene, camera)
        } else {
          renderer.compile(scene, camera)
        }
      } catch (err) {
        if (disposed || failedScene) return
        failScene('Unable to compile shaders for the 3D scene. Please retry.', err)
        return
      }
      if (disposed || failedScene) return

      const gl = renderer.getContext()
      if (gl.isContextLost()) {
        failScene('WebGL context was lost while preparing the 3D scene. Please retry.')
        return
      }

      if (composer) composer.render(0)
      else renderer.render(scene, camera)
      gl.flush()

      if (gl.isContextLost()) {
        failScene('WebGL context was lost while rendering the opening frame. Please retry.')
        return
      }

      // Wait one animation frame after the first full render so the canvas buffer is committed before unveiling.
      await new Promise<void>(resolve => {
        raf = requestAnimationFrame(() => resolve())
      })
      if (disposed || failedScene) return

      presented = true
      sceneReady = true
      const introMs = cfg.mode === 'auto' && !reduced ? (cfg.autoDuration + cfg.autoHold) * 1000 + 500 : 1500
      perfWindowStart = performance.now() + introMs
      stage.parentElement?.style.setProperty('--download', '1')
      onProgressRef.current?.(1)
      renderer.domElement.style.opacity = '1'
      if (revealedRef.current) startAutoRef.current?.()
      onPhaseRef.current?.('FIRST_FRAME_RENDERED')
      onSceneReadyRef.current?.()
      onReadyRef.current?.(true)
      previous = performance.now()
      raf = requestAnimationFrame(draw)
    }

    triggerInit = () => {
      void warmupAndPresent()
    }
    triggerInit()

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)

      if (!sceneReady || !model || failedScene) return
      const r = (hero ?? root).getBoundingClientRect()
      if (r.bottom <= 0 || r.top >= innerHeight || document.querySelector('dialog[open]')) {
        previous = now
        return
      }
      const travel = hero && !reduced ? THREE.MathUtils.clamp(-r.top / Math.max(1, r.height - el.clientHeight), 0, 1) : 0
      const elapsed = (now - previous) / 1000
      const delta = Math.min(.05, elapsed)
      previous = now
      if (!reduced) damp2(gaze, pointer, .35, delta)
      let p = 0
      if (cfg.mode === 'scroll') {
        p = cfg.overrideScroll ? cfg.scrollPreview : reduced ? 0.35 : travel
      } else if (cfg.mode === 'auto') {
        if (reduced) p = 1
        else if (cfg.overrideScroll) p = cfg.scrollPreview
        else p = autoArmed ? autoProgress(now) : 0
      }

      applyScenePose(p, travel)
      if (!reduced) {
        if (cfg.windEnabled) {
          windTime.value += delta * cfg.windSpeed
        }
        if (cfg.birdsVisible) fly.update(Math.min(elapsed, .2))
        gardenEnv?.update(windTime.value)
      }
      fly.setVisible?.(cfg.birdsVisible)
      // Refresh shadows only occasionally while the sun moves during the intro
      // (its motion is subtle), then freeze them so wind sway never triggers depth passes.
      const sunMoving = !hero || p !== lastSun
      sun.shadow.autoUpdate = false
      if (sunMoving && now - lastShadowRefresh > 120) {
        sun.shadow.needsUpdate = true
        lastShadowRefresh = now
      }
      lastSun = p
      if (!reduced) swing?.(delta, windTime.value, gaze.x)
      if (composer) composer.render(delta)
      else renderer.render(scene, camera)
      // Adaptive resolution: once the intro has settled, step the pixel ratio down
      // if a low-end GPU still can't hold ~60fps.
      if (presented && perfWindowStart > 0 && now >= perfWindowStart) {
        perfSamples[perfCount++] = elapsed * 1000
        if (perfCount >= perfSamples.length) {
          const sorted = Array.from(perfSamples).sort((a, b) => a - b)
          const median = sorted[Math.floor(sorted.length / 2)]
          if (median > 17.8 && renderScale > 0.8) {
            renderScale = Math.max(0.8, renderScale - 0.1)
            applyPixelRatio()
            if (composer) composer.setSize(el.clientWidth, el.clientHeight)
          }
          perfCount = 0
        }
      }
    }
    // Stop the frame loop completely when the hero leaves the viewport.
    const visibility = new IntersectionObserver(([entry]) => {
      if (disposed || !sceneReady) return
      cancelAnimationFrame(raf)
      if (entry.isIntersecting) {
        previous = performance.now()
        raf = requestAnimationFrame(draw)
      }
    })
    visibility.observe(hero ?? root)

    return () => {
      disposed = true
      startAutoRef.current = null
      triggerInit = null
      cancelAnimationFrame(raf)
      visibility.disconnect()
      observer.disconnect()
      stage.removeEventListener('pointermove', track)
      stage.removeEventListener('pointerleave', reset)

      gardenEnv?.dispose()
      pbrHandle?.dispose()
      cloudsBack.dispose()
      cloudsFront.dispose()
      cloudGeo.dispose()
      flyClouds.forEach((c) => c.mat.dispose())
      draco.dispose()
      controls.dispose()
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          if (o instanceof THREE.InstancedMesh) o.dispose()
          o.geometry.dispose()
          const mats = Array.isArray(o.material) ? o.material : [o.material]
          mats.forEach((m) => {
            for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose()
            m.dispose()
          })
        }
      })
      scene.environment?.dispose()
      sun.shadow.dispose()
      fill.shadow.dispose()
      composer?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  return (
    <section
      ref={section}
      aria-label="Aarambika 3D cinematic view"
      style={{ position: 'absolute', inset: 0, padding: 0, overflow: 'hidden' }}
    >
      <div
        ref={host}
        aria-hidden={!orbitActive}
        data-lenis-prevent={orbitActive || undefined}
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: orbitActive ? 'auto' : 'none',
          cursor: orbitActive ? 'grab' : 'default',
          background: failed ? "url('/images/hero-sunrise.jpg') center / cover" : 'transparent',
        }}
      />
    </section>
  )
}
