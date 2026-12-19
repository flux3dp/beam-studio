import React, { useEffect, useMemo } from 'react';

import { Edges, Stage } from '@react-three/drei';
import { ExtrudeGeometry } from 'three';
import { useShallow } from 'zustand/react/shallow';

import { getFrontBackShape, getLeftRightShape, getTopBottomShape } from '@core/app/components/boxgen/Shape';
import { useBoxgenStore } from '@core/app/stores/boxgenStore';
import Canvas from '@core/app/widgets/three/Canvas';
import { prismPanels } from '@core/helpers/boxgen/prism';
import type { IController } from '@core/interfaces/IBoxgen';

type Placement = [number, number, number];

interface PairProps {
  data: IController;
  first: Placement;
  opposite?: false | Placement;
  rotation: Placement;
  shape: typeof getFrontBackShape;
}

// Opposite panels have identical joints and thickness. Triangulate once per
// pair, and release the shared geometry when the design changes or closes.
const BoxFaces = ({ data, first, opposite, rotation, shape }: PairProps) => {
  const geometry = useMemo(
    () => new ExtrudeGeometry(shape(data).shape, { bevelEnabled: false, depth: data.sheetThickness, steps: 2 }),
    [data, shape],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

  const face = (position: Placement) => (
    <mesh geometry={geometry} position={position} rotation={rotation}>
      <meshNormalMaterial />
      <Edges />
    </mesh>
  );

  return (
    <>
      {face(first)}
      {opposite && face(opposite)}
    </>
  );
};

const BoxCanvas = (): React.JSX.Element => {
  const boxData = useBoxgenStore((state) => state.boxData);

  const { cover, depth, height, sheetThickness, width } = boxData;
  const panels = useMemo(() => (boxData.sides !== undefined ? prismPanels(boxData) : null), [boxData]);
  // A change in the perpendicular dimension only moves these faces.
  const top = useBoxgenStore(useShallow(({ boxData: data }) => ({ ...data, height: data.depth })));
  const side = useBoxgenStore(useShallow(({ boxData: data }) => ({ ...data, width: data.depth })));
  const size = panels ? (panels[0]?.width ?? 80) + 20 : Math.max(boxData.width, boxData.height, boxData.depth) + 20;

  return (
    <Canvas
      camera={{
        far: 1000,
        fov: 55,
        near: 0.1,
        position: [150, 150, 150],
      }}
      dockController
      frameloop="demand"
    >
      <color args={['#fafafa']} attach="background" />
      <Stage adjustCamera={panels ? 1.5 : 1.9} environment={null} shadows={false}>
        {panels ? (
          <group position={[0, boxData.height / 2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            {panels.map(({ pose, shape, text }) => (
              <group key={text} position={pose.position} quaternion={pose.rotation}>
                <mesh position={[0, 0, -boxData.sheetThickness / 2]} scale={[1, -1, 1]}>
                  <extrudeGeometry args={[shape, { bevelEnabled: false, depth: boxData.sheetThickness }]} />
                  <meshNormalMaterial />
                  <Edges />
                </mesh>
              </group>
            ))}
          </group>
        ) : (
          <>
            <BoxFaces
              data={top}
              first={[0, sheetThickness, 0]}
              opposite={cover && [0, height, 0]}
              rotation={[Math.PI / 2, 0, 0]}
              shape={getTopBottomShape}
            />
            <BoxFaces
              data={boxData}
              first={[0, height / 2, -depth / 2]}
              opposite={[0, height / 2, depth / 2 - sheetThickness]}
              rotation={[0, 0, Math.PI]}
              shape={getFrontBackShape}
            />
            <BoxFaces
              data={side}
              first={[-width / 2, height / 2, 0]}
              opposite={[width / 2 - sheetThickness, height / 2, 0]}
              rotation={[0, Math.PI / 2, Math.PI]}
              shape={getLeftRightShape}
            />
          </>
        )}
        <gridHelper args={[size, size / 10]} />
      </Stage>
    </Canvas>
  );
};

export default BoxCanvas;
