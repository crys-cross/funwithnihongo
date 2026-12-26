import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { CanvasTexture, NearestFilter, SRGBColorSpace } from 'three';

type Options = { width: number; height: number; font?: string; text?: string; pixelated?: boolean };

/** Draws a texture on a 2D canvas, then again once its web font has loaded. */
export function useCanvasTexture(options: Options, draw: (ctx: CanvasRenderingContext2D) => void) {
  const { width, height, font, text = '', pixelated = false } = options;
  const invalidate = useThree((state) => state.invalidate);

  const { texture, ctx } = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    if (pixelated) {
      texture.minFilter = texture.magFilter = NearestFilter;
      texture.generateMipmaps = false;
    }
    return { texture, ctx: canvas.getContext('2d')! };
  }, [width, height, pixelated]);

  useEffect(() => {
    let current = true;
    const paint = () => {
      if (!current) return;
      ctx.clearRect(0, 0, width, height);
      draw(ctx);
      texture.needsUpdate = true;
      invalidate();
    };
    paint();
    if (font) void document.fonts.load(font, text).then(paint, () => {});
    return () => { current = false; };
    // The drawing depends only on these inputs; callers pass a fresh closure each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texture, ctx, width, height, font, text, invalidate]);

  useEffect(() => () => texture.dispose(), [texture]);

  return texture;
}
