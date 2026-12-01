'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface ProductColorState {
  /** 当前选中的颜色名；未选时为 null */
  selectedColor: string | null;
  /** 主图位置要显示的图片（ERP 原始路径）；null = 用图集第一张 */
  activeImage: string | null;
  selectColor: (name: string, imagePath: string | null) => void;
  showImage: (path: string) => void;
}

const ProductColorContext = createContext<ProductColorState | null>(null);

/** 详情页里「颜色选项」和「图集」分处两栏，用它共享选中的颜色和主图。 */
/** initialColor：进页面时默认选中的颜色；initialImage：同时把主图设成这张（不传则不改主图）。 */
export function ProductColorProvider({ children, initialColor = null, initialImage = null }: {
  children: ReactNode; initialColor?: string | null; initialImage?: string | null;
}) {
  const [selectedColor, setSelectedColor] = useState<string | null>(initialColor);
  const [activeImage, setActiveImage] = useState<string | null>(initialImage);

  const value = useMemo<ProductColorState>(() => ({
    selectedColor,
    activeImage,
    selectColor: (name, imagePath) => {
      setSelectedColor(name);
      if (imagePath) setActiveImage(imagePath);
    },
    showImage: setActiveImage,
  }), [selectedColor, activeImage]);

  return <ProductColorContext.Provider value={value}>{children}</ProductColorContext.Provider>;
}

export function useProductColor(): ProductColorState {
  const state = useContext(ProductColorContext);
  if (!state) throw new Error('useProductColor must be used inside ProductColorProvider');
  return state;
}
