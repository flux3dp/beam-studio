import React, { useEffect, useRef, useState } from 'react';

import { OrbitControls } from '@react-three/drei';
import type { RenderProps } from '@react-three/fiber';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

import CanvasController from './CanvasController';
import styles from './CanvasController.module.scss';

interface CameraProps {
  zoomKey: number;
  zoomRatio?: number;
}

const Camera = ({ zoomKey, zoomRatio = 1.5 }: CameraProps) => {
  const currentZoomKey = useRef(zoomKey);
  const [position, setPosition] = useState<null | THREE.Vector3>(null);

  const invalidate = useThree((state) => state.invalidate);

  // A zoom button changes React state, not a mesh. Start the demand loop and
  // keep it active only while interpolating toward the new camera position.
  useEffect(() => {
    if (zoomKey !== currentZoomKey.current) invalidate();
  }, [zoomKey, invalidate]);

  useFrame(({ camera, frameloop }) => {
    if (zoomKey !== currentZoomKey.current) {
      if (zoomKey === 0) {
        setPosition(null);
      } else if (zoomKey > 0) {
        setPosition(
          new THREE.Vector3(
            camera.position.x / zoomRatio,
            camera.position.y / zoomRatio,
            camera.position.z / zoomRatio,
          ),
        );
      } else {
        setPosition(
          new THREE.Vector3(
            camera.position.x * zoomRatio,
            camera.position.y * zoomRatio,
            camera.position.z * zoomRatio,
          ),
        );
      }

      currentZoomKey.current = zoomKey;

      if (frameloop === 'demand') invalidate();
    }

    if (position) {
      const dist = camera.position.distanceTo(position);

      if (dist < 1) {
        setPosition(null);
      } else {
        camera.position.lerp(position, 0.1);

        if (frameloop === 'demand') invalidate();
      }
    }
  });

  return null;
};

interface Props extends RenderProps<HTMLCanvasElement> {
  children?: React.ReactNode;
  dockController?: boolean;
  orbitControls?: React.ReactNode;
  withController?: boolean;
}

const ThreeCanvas = ({
  children,
  dockController,
  orbitControls,
  withController = true,
  ...props
}: Props): React.JSX.Element => {
  const [resetKey, setResetKey] = useState(0);
  const [zoomKey, setZoomKey] = useState(0);

  const controller = withController && (
    <CanvasController docked={dockController} setResetKey={setResetKey} setZoomKey={setZoomKey} />
  );
  const scene = (
    <Canvas key={resetKey} {...props}>
      {children}
      {orbitControls ?? <OrbitControls dampingFactor={0.3} />}
      <Camera zoomKey={zoomKey} />
    </Canvas>
  );

  return dockController ? (
    <>
      <div className={styles.artwork}>{scene}</div>
      {controller}
    </>
  ) : (
    <>
      {controller}
      {scene}
    </>
  );
};

export default ThreeCanvas;
