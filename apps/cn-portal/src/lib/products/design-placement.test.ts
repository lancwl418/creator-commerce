import { describe, expect, it } from 'vitest';
import { buildDesignPlacements, clipToCanvas, rotatedBounds } from './design-placement';

const image = (overrides: Record<string, unknown> = {}, transform: Record<string, unknown> = {}) => ({
  type: 'image', visible: true, opacity: 1, data: { type: 'image', src: 'data:image/png;base64,AAAA' },
  transform: { x: 100, y: 200, width: 560, height: 420, scaleX: 0.5, scaleY: 0.5, rotation: 0, ...transform },
  ...overrides,
});
const meta = { mockupWidth: 800, mockupHeight: 800 };

describe('设计图层的摆放', () => {
  it('尺寸按缩放后的大小，图片地址换成已上传的图案地址', () => {
    expect(buildDesignPlacements([image()], meta, ['https://r2/a.png'])).toEqual({
      mockupWidth: 800, mockupHeight: 800,
      layers: [{ src: 'https://r2/a.png', x: 100, y: 200, width: 280, height: 210, rotation: 0, opacity: 1, flipX: false, flipY: false }],
    });
  });

  it('图案地址按图片图层的顺序对应；隐藏的图层不摆但仍占一个位置', () => {
    const result = buildDesignPlacements(
      [image({ visible: false }), { type: 'text', data: { type: 'text' } }, image({}, { x: 5 })], meta, ['a', 'b']
    );
    expect(result?.layers.map((l) => [l.src, l.x])).toEqual([['b', 5]]);
  });

  it('没有底图尺寸、没有图片图层或缺图案地址时返回 null', () => {
    expect(buildDesignPlacements([image()], { mockupWidth: null, mockupHeight: 800 }, ['a'])).toBeNull();
    expect(buildDesignPlacements([], meta, ['a'])).toBeNull();
    expect(buildDesignPlacements([image()], meta, [])).toBeNull();
    expect(buildDesignPlacements(null, meta, null)).toBeNull();
  });
});

describe('旋转与裁剪', () => {
  it('不旋转时外接矩形就是原矩形', () => {
    expect(rotatedBounds(200, 100, 0)).toEqual({ offsetX: 0, offsetY: 0, width: 200, height: 100 });
  });

  it('顺时针转 90 度：绕左上角转到左侧', () => {
    const b = rotatedBounds(200, 100, 90);
    expect([b.offsetX, b.offsetY, b.width, b.height].map((n) => Math.round(n))).toEqual([-100, 0, 100, 200]);
  });

  it('超出画布的部分被裁掉，完全在外面返回 null', () => {
    expect(clipToCanvas(-50, 700, 200, 200, 800, 800)).toEqual({ left: 0, top: 700, cropLeft: 50, cropTop: 0, width: 150, height: 100 });
    expect(clipToCanvas(100, 100, 50, 50, 800, 800)).toEqual({ left: 100, top: 100, cropLeft: 0, cropTop: 0, width: 50, height: 50 });
    expect(clipToCanvas(900, 0, 50, 50, 800, 800)).toBeNull();
  });
});
