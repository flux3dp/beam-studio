import React, { useRef } from 'react';

import { Edges, Stage } from '@react-three/drei';
import * as THREE from 'three';
import { Vector3 } from 'three';

import { getFrontBackShape, getLeftRightShape, getTopBottomShape } from '@core/app/components/boxgen/Shape';
import { useBoxgenStore } from '@core/app/stores/boxgenStore';
import Canvas from '@core/app/widgets/three/Canvas';
import { prismPanels } from '@core/helpers/boxgen/prism';

const BoxFace = ({
  position,
  type,
}: {
  position: Vector3;
  type: 'FrontBack' | 'LeftRight' | 'TopBottom';
}): React.JSX.Element => {
  const boxData = useBoxgenStore((state) => state.boxData);
  const ref = useRef<THREE.Mesh>(null);
  const extrudeRef = useRef<THREE.ExtrudeGeometry>(null);

  const extrudeSettings = {
    bevelEnabled: false,
    depth: boxData.sheetThickness,
    steps: 2,
  };

  let rotation: THREE.Euler;
  let shape: { shape: THREE.Shape };

  switch (type) {
    case 'TopBottom':
      rotation = new THREE.Euler(Math.PI / 2, 0, 0, 'XYZ');
      shape = getTopBottomShape({ ...boxData, height: boxData.depth, width: boxData.width });
      break;
    case 'FrontBack':
      rotation = new THREE.Euler(0, 0, Math.PI, 'XYZ');
      shape = getFrontBackShape({ ...boxData, height: boxData.height, width: boxData.width });
      break;
    case 'LeftRight':
    default:
      rotation = new THREE.Euler(0, Math.PI / 2, Math.PI, 'XYZ');
      shape = getLeftRightShape({ ...boxData, height: boxData.height, width: boxData.depth });
      break;
  }

  return (
    <mesh position={position} ref={ref} rotation={rotation}>
      {}
      <extrudeGeometry args={[shape.shape, extrudeSettings]} ref={extrudeRef} />
      <meshNormalMaterial />
      <Edges />
    </mesh>
  );
};

const BoxCanvas = (): React.JSX.Element => {
  const boxData = useBoxgenStore((state) => state.boxData);

  const panels = boxData.sides !== undefined ? prismPanels(boxData) : null;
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
            <BoxFace position={new Vector3(0, boxData.sheetThickness, 0)} type="TopBottom" />
            {boxData.cover ? <BoxFace position={new Vector3(0, boxData.height, 0)} type="TopBottom" /> : null}
            <BoxFace position={new Vector3(0, boxData.height / 2, -boxData.depth / 2)} type="FrontBack" />
            <BoxFace
              position={new Vector3(0, boxData.height / 2, boxData.depth / 2 - boxData.sheetThickness)}
              type="FrontBack"
            />
            <BoxFace position={new Vector3(-boxData.width / 2, boxData.height / 2, 0)} type="LeftRight" />
            <BoxFace
              position={new Vector3(boxData.width / 2 - boxData.sheetThickness, boxData.height / 2, 0)}
              type="LeftRight"
            />
          </>
        )}
        <gridHelper args={[size, size / 10]} />
      </Stage>
    </Canvas>
  );
};

export default BoxCanvas;
