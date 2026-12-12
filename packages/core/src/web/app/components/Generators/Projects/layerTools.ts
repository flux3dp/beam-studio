import type { Copy } from './types';

export interface LayerTool {
  description: Copy;
  id: 'layered-cutting' | 'model-slicer';
  keywords: string;
  name: Copy;
}

export const layerTools: LayerTool[] = [
  {
    description: ['Image or AI artwork', '從圖片或 AI 底稿製作'],
    id: 'layered-cutting',
    keywords: 'generator layered cutting paper cut landscape shadow box 疊層畫 紙雕 圖片分層 切割 產生器',
    name: ['Layered Cutting', '分層切割'],
  },
  {
    description: ['Slice a 3D model', 'STL 模型切片與排版'],
    id: 'model-slicer',
    keywords: 'generator 3D model layer slicer STL stack 模型疊層 立體模型 分層 切片 產生器',
    name: ['3D Model Layers', '3D 模型疊層'],
  },
];
