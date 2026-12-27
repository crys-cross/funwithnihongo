import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { paintQueue, shownAfter, tierFor } from './paintQueue.ts';
import { type LayerName, layerNames } from './paintSpec.ts';

const urls = import.meta.glob<string>('./paint/*/*.webp', { query: '?url', import: 'default', eager: true });

const blank = new DataTexture(new Uint8Array(4), 1, 1);
blank.needsUpdate = true;

type Layer = { map: { value: Texture }; shown: { value: number } };
/** Every painted layer, for shaders to share. `shown` goes from 0, plain colors, to 1 once the image is there. */
export const paint = Object.fromEntries(layerNames.map((name): [LayerName, Layer] => [name, { map: { value: blank }, shown: { value: 0 } }])) as Record<LayerName, Layer>;

/** These repeat, so their edges must wrap. */
const wraps = new Set<LayerName>(['clouds', 'houses', 'stone']);

async function fetchImage(url: string, signal: AbortSignal) {
  const answer = await fetch(url, { signal });
  if (!answer.ok) return undefined;
  // Decoded away from the main thread, and already the right way up for WebGL.
  return createImageBitmap(await answer.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}

/** Back to plain colors. */
function clearPaint() {
  for (const layer of Object.values(paint)) {
    if (layer.map.value !== blank) layer.map.value.dispose();
    layer.map.value = blank;
    layer.shown.value = 0;
  }
}

/** Loads the painted scenery and fades it in. Mount it once. */
export function PaintLoader({ playing, still }: { playing: boolean; still: boolean }) {
  const { gl, invalidate } = useThree();
  const queue = useRef<ReturnType<typeof paintQueue> | null>(null);
  const now = useRef({ playing, still });
  now.current = { playing, still };

  useEffect(() => {
    const show = (name: LayerName, image: ImageBitmap) => {
      const map = new Texture(image);
      map.colorSpace = SRGBColorSpace;
      map.flipY = false;
      map.minFilter = LinearMipmapLinearFilter;
      map.magFilter = LinearFilter;
      map.anisotropy = name === 'stone' ? 4 : 2;
      map.wrapS = wraps.has(name) ? RepeatWrapping : ClampToEdgeWrapping;
      map.wrapT = name === 'stone' ? RepeatWrapping : ClampToEdgeWrapping;
      map.needsUpdate = true;
      try {
        gl.initTexture(map);
      } catch (error) {
        map.dispose();
        throw error;
      } finally {
        // The graphics card has its own copy now.
        image.close();
      }
      paint[name].map.value = map;
      paint[name].shown.value = shownAfter(0, 0.001, now.current.still);
      invalidate();
    };
    const begin = () => {
      const tier = tierFor(Math.min(screen.width, screen.height), gl.capabilities.maxTextureSize);
      const work = paintQueue<ImageBitmap>({
        load: async (name, signal) => { const url = urls[`./paint/${tier}/${name}.webp`]; return url ? fetchImage(url, signal) : undefined; },
        show, drop: (image) => image.close(),
        rest: () => new Promise((resolve) => { requestAnimationFrame(resolve); }),
      });
      queue.current = work;
      work.go(now.current.playing);
    };
    const end = () => { queue.current?.stop(); queue.current = null; clearPaint(); };
    // A phone may take its graphics memory back while the page is in the background. Then everything loads again.
    const restore = () => { begin(); invalidate(); };
    begin();
    gl.domElement.addEventListener('webglcontextlost', end);
    gl.domElement.addEventListener('webglcontextrestored', restore);
    return () => {
      gl.domElement.removeEventListener('webglcontextlost', end);
      gl.domElement.removeEventListener('webglcontextrestored', restore);
      end();
    };
  }, [gl, invalidate]);

  useEffect(() => queue.current?.go(playing), [playing]);

  useFrame((_, delta) => {
    for (const { map, shown } of Object.values(paint)) if (map.value !== blank && shown.value < 1) shown.value = shownAfter(shown.value, delta, still);
  });
  return null;
}
